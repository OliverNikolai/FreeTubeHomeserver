'use strict'

const path = require('path')
const express = require('express')
const Datastore = require('@seald-io/nedb')

const PORT = parseInt(process.env.PORT || '7278', 10)
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '../../data')
const STATIC_DIR = path.join(__dirname, '../../dist/web')

// DBActions — inlined from src/constants.js to avoid ES module import issues
const DBActions = {
  GENERAL: { CREATE: 0, FIND: 1, UPSERT: 2, DELETE: 3, DELETE_MULTIPLE: 4, DELETE_ALL: 5, OVERWRITE: 6 },
  HISTORY: { UPDATE_WATCH_PROGRESS: 20, UPDATE_PLAYLIST: 21 },
  PROFILES: { ADD_CHANNEL: 20, REMOVE_CHANNEL: 21 },
  PLAYLISTS: { UPSERT_VIDEO: 20, UPSERT_VIDEOS: 21, DELETE_VIDEO_ID: 22, DELETE_VIDEO_IDS: 23, DELETE_ALL_VIDEOS: 24 },
  SUBSCRIPTION_CACHE: {
    UPDATE_VIDEOS_BY_CHANNEL: 20,
    UPDATE_LIVE_STREAMS_BY_CHANNEL: 21,
    UPDATE_SHORTS_BY_CHANNEL: 22,
    UPDATE_SHORTS_WITH_CHANNEL_PAGE_SHORTS_BY_CHANNEL: 23,
    UPDATE_COMMUNITY_POSTS_BY_CHANNEL: 24,
  },
}

// NeDB datastores — mirror of src/datastores/index.js (server path variant)
function createDatastore(name) {
  return new Datastore({ filename: path.join(DATA_DIR, `${name}.db`), autoload: false, corruptAlertThreshold: 1 })
}

const db = {
  settings: createDatastore('settings'),
  history: createDatastore('history'),
  profiles: createDatastore('profiles'),
  playlists: createDatastore('playlists'),
  searchHistory: createDatastore('search-history'),
  subscriptionCache: createDatastore('subscription-cache'),
}

async function loadDatastores() {
  await Promise.all(Object.values(db).map(store => store.loadDatabaseAsync()))
}

// DB operation handlers — mirrors src/datastores/handlers/base.js
const handlers = {
  async settings(action, data) {
    switch (action) {
      case DBActions.GENERAL.FIND: {
        // Run one-time migrations (matches base.js Settings.find())
        const currentLocale = await db.settings.findOneAsync({ _id: 'currentLocale' })
        if (currentLocale?.value.includes('_')) {
          await db.settings.updateAsync({ _id: 'currentLocale' }, { _id: 'currentLocale', value: currentLocale.value.replace('_', '-') }, { upsert: true })
        }

        const externalPlayerCustomArgs = await db.settings.findOneAsync({ _id: 'externalPlayerCustomArgs' })
        if (externalPlayerCustomArgs && !externalPlayerCustomArgs.value.startsWith('[')) {
          const newValue = externalPlayerCustomArgs.value.length > 0
            ? JSON.stringify(externalPlayerCustomArgs.value.split(';'))
            : '[]'
          await db.settings.updateAsync({ _id: 'externalPlayerCustomArgs' }, { _id: 'externalPlayerCustomArgs', value: newValue }, { upsert: true })
        }

        const defaultTheatreMode = await db.settings.findOneAsync({ _id: 'defaultTheatreMode' })
        if (defaultTheatreMode) {
          if (defaultTheatreMode.value) {
            await db.settings.updateAsync({ _id: 'defaultViewingMode' }, { _id: 'defaultViewingMode', value: 'theatre' }, { upsert: true })
          }
          await db.settings.removeAsync({ _id: 'defaultTheatreMode' })
        }

        const saveWatchedProgress = await db.settings.findOneAsync({ _id: 'saveWatchedProgress' })
        const watchedProgressSavingMode = await db.settings.findOneAsync({ _id: 'watchedProgressSavingMode' })
        if (saveWatchedProgress && !watchedProgressSavingMode) {
          if (!saveWatchedProgress.value) {
            await db.settings.updateAsync({ _id: 'watchedProgressSavingMode' }, { _id: 'watchedProgressSavingMode', value: 'never' }, { upsert: true })
          }
          await db.settings.removeAsync({ _id: 'saveWatchedProgress' })
        }

        const screenshotAskPath = await db.settings.findOneAsync({ _id: 'screenshotAskPath' })
        if (screenshotAskPath) {
          await db.settings.updateAsync({ _id: 'screenshotMode' }, { _id: 'screenshotMode', value: screenshotAskPath.value ? 'prompt_folder' : 'default_folder' }, { upsert: true })
          await db.settings.removeAsync({ _id: 'screenshotAskPath' })
        }

        return db.settings.findAsync({ _id: { $ne: 'bounds' } })
      }

      case DBActions.GENERAL.UPSERT:
        if (data._id === 'screenshotFolderPath') return null
        return db.settings.updateAsync({ _id: data._id }, { _id: data._id, value: data.value }, { upsert: true })

      default:
        throw new Error('invalid settings db action')
    }
  },

  async history(action, data) {
    switch (action) {
      case DBActions.GENERAL.FIND:
        return db.history.findAsync({}).sort({ timeWatched: -1 })

      case DBActions.GENERAL.UPSERT:
        return db.history.updateAsync({ videoId: data.videoId }, data, { upsert: true })

      case DBActions.GENERAL.OVERWRITE:
        await db.history.removeAsync({}, { multi: true })
        return db.history.insertAsync(data)

      case DBActions.HISTORY.UPDATE_WATCH_PROGRESS:
        return db.history.updateAsync({ videoId: data.videoId }, { $set: { watchProgress: data.watchProgress } }, { upsert: true })

      case DBActions.HISTORY.UPDATE_PLAYLIST:
        return db.history.updateAsync(
          { videoId: data.videoId },
          { $set: { lastViewedPlaylistId: data.lastViewedPlaylistId, lastViewedPlaylistType: data.lastViewedPlaylistType, lastViewedPlaylistItemId: data.lastViewedPlaylistItemId } },
          { upsert: true }
        )

      case DBActions.GENERAL.DELETE:
        return db.history.removeAsync({ videoId: data })

      case DBActions.GENERAL.DELETE_ALL:
        return db.history.removeAsync({}, { multi: true })

      default:
        throw new Error('invalid history db action')
    }
  },

  async profiles(action, data) {
    switch (action) {
      case DBActions.GENERAL.CREATE:
        return db.profiles.insertAsync(data)

      case DBActions.GENERAL.FIND:
        return db.profiles.findAsync({})

      case DBActions.GENERAL.UPSERT:
        return db.profiles.updateAsync({ _id: data._id }, data, { upsert: true })

      case DBActions.PROFILES.ADD_CHANNEL:
        if (data.profileIds.length === 1) {
          return db.profiles.updateAsync({ _id: data.profileIds[0] }, { $push: { subscriptions: data.channel } })
        }
        return db.profiles.updateAsync({ _id: { $in: data.profileIds } }, { $push: { subscriptions: data.channel } }, { multi: true })

      case DBActions.PROFILES.REMOVE_CHANNEL:
        if (data.profileIds.length === 1) {
          return db.profiles.updateAsync({ _id: data.profileIds[0] }, { $pull: { subscriptions: { id: data.channelId } } })
        }
        return db.profiles.updateAsync({ _id: { $in: data.profileIds } }, { $pull: { subscriptions: { id: data.channelId } } }, { multi: true })

      case DBActions.GENERAL.DELETE:
        return db.profiles.removeAsync({ _id: data })

      default:
        throw new Error('invalid profiles db action')
    }
  },

  async playlists(action, data) {
    switch (action) {
      case DBActions.GENERAL.CREATE:
        return db.playlists.insertAsync(data)

      case DBActions.GENERAL.FIND:
        return db.playlists.findAsync({})

      case DBActions.GENERAL.UPSERT:
        return db.playlists.updateAsync({ _id: data._id }, { $set: data }, { upsert: true })

      case DBActions.PLAYLISTS.UPSERT_VIDEO:
        return db.playlists.updateAsync({ _id: data._id }, { $push: { videos: data.videoData }, $set: { lastUpdatedAt: data.lastUpdatedAt } }, { upsert: true })

      case DBActions.PLAYLISTS.UPSERT_VIDEOS:
        return db.playlists.updateAsync({ _id: data._id }, { $push: { videos: { $each: data.videos } }, $set: { lastUpdatedAt: data.lastUpdatedAt } }, { upsert: true })

      case DBActions.GENERAL.DELETE:
        return db.playlists.removeAsync({ _id: data, protected: { $ne: true } })

      case DBActions.PLAYLISTS.DELETE_VIDEO_ID:
        if (data.playlistItemId != null) {
          return db.playlists.updateAsync({ _id: data._id }, { $pull: { videos: { playlistItemId: data.playlistItemId } }, $set: { lastUpdatedAt: data.lastUpdatedAt } }, { upsert: true })
        } else if (data.videoId != null) {
          return db.playlists.updateAsync({ _id: data._id }, { $pull: { videos: { videoId: data.videoId } }, $set: { lastUpdatedAt: data.lastUpdatedAt } }, { upsert: true })
        }
        throw new Error(`Both videoId & playlistItemId are absent, _id: ${data._id}`)

      case DBActions.PLAYLISTS.DELETE_VIDEO_IDS:
        return db.playlists.updateAsync({ _id: data._id }, { $pull: { videos: { playlistItemId: { $in: data.playlistItemIds } } }, $set: { lastUpdatedAt: data.lastUpdatedAt } }, { upsert: true })

      case DBActions.PLAYLISTS.DELETE_ALL_VIDEOS:
        return db.playlists.updateAsync({ _id: data }, { $set: { videos: [] } }, { upsert: true })

      case DBActions.GENERAL.DELETE_MULTIPLE:
        return db.playlists.removeAsync({ _id: { $in: data }, protected: { $ne: true } })

      case DBActions.GENERAL.DELETE_ALL:
        return db.playlists.removeAsync({}, { multi: true })

      default:
        throw new Error('invalid playlists db action')
    }
  },

  async searchHistory(action, data) {
    switch (action) {
      case DBActions.GENERAL.FIND:
        return db.searchHistory.findAsync({}).sort({ lastUpdatedAt: -1 })

      case DBActions.GENERAL.UPSERT:
        return db.searchHistory.updateAsync({ _id: data._id }, data, { upsert: true })

      case DBActions.GENERAL.OVERWRITE:
        await db.searchHistory.removeAsync({}, { multi: true })
        return db.searchHistory.insertAsync(data)

      case DBActions.GENERAL.DELETE:
        return db.searchHistory.removeAsync({ _id: data })

      case DBActions.GENERAL.DELETE_ALL:
        return db.searchHistory.removeAsync({}, { multi: true })

      default:
        throw new Error('invalid searchHistory db action')
    }
  },

  async subscriptionCache(action, data) {
    switch (action) {
      case DBActions.GENERAL.FIND:
        return db.subscriptionCache.findAsync({})

      case DBActions.SUBSCRIPTION_CACHE.UPDATE_VIDEOS_BY_CHANNEL:
        return db.subscriptionCache.updateAsync({ _id: data.channelId }, { $set: { videos: data.entries, videosTimestamp: data.timestamp } }, { upsert: true })

      case DBActions.SUBSCRIPTION_CACHE.UPDATE_LIVE_STREAMS_BY_CHANNEL:
        return db.subscriptionCache.updateAsync({ _id: data.channelId }, { $set: { liveStreams: data.entries, liveStreamsTimestamp: data.timestamp } }, { upsert: true })

      case DBActions.SUBSCRIPTION_CACHE.UPDATE_SHORTS_BY_CHANNEL:
        return db.subscriptionCache.updateAsync({ _id: data.channelId }, { $set: { shorts: data.entries, shortsTimestamp: data.timestamp } }, { upsert: true })

      case DBActions.SUBSCRIPTION_CACHE.UPDATE_SHORTS_WITH_CHANNEL_PAGE_SHORTS_BY_CHANNEL: {
        const doc = await db.subscriptionCache.findOneAsync({ _id: data.channelId }, { shorts: 1 })
        if (!Array.isArray(doc?.shorts)) return null

        let hasUpdates = false
        doc.shorts.forEach(cachedVideo => {
          const channelVideo = data.entries.find(short => cachedVideo.videoId === short.videoId)
          if (!channelVideo) return
          hasUpdates = true
          cachedVideo.title = channelVideo.title
          cachedVideo.author = channelVideo.author
          if (channelVideo.viewCount > cachedVideo.viewCount) cachedVideo.viewCount = channelVideo.viewCount
        })

        if (hasUpdates) {
          return db.subscriptionCache.updateAsync({ _id: data.channelId }, { $set: { shorts: doc.shorts } })
        }
        return null
      }

      case DBActions.SUBSCRIPTION_CACHE.UPDATE_COMMUNITY_POSTS_BY_CHANNEL:
        return db.subscriptionCache.updateAsync({ _id: data.channelId }, { $set: { communityPosts: data.entries, communityPostsTimestamp: data.timestamp } }, { upsert: true })

      case DBActions.GENERAL.DELETE_MULTIPLE:
        return db.subscriptionCache.removeAsync({ _id: { $in: data } }, { multi: true })

      case DBActions.GENERAL.DELETE_ALL:
        return db.subscriptionCache.removeAsync({}, { multi: true })

      default:
        throw new Error('invalid subscriptionCache db action')
    }
  },
}

async function main() {
  await loadDatastores()

  const app = express()
  app.use(express.json({ limit: '50mb' }))

  // YouTube HTTP proxy — forwards youtubei.js requests from the browser (bypasses CORS)
  app.post('/api/proxy', async (req, res) => {
    const { url, method, headers, body } = req.body
    try {
      const response = await fetch(url, {
        method,
        headers,
        body: body ?? undefined,
      })
      const responseBody = await response.text()
      const responseHeaders = {}
      response.headers.forEach((value, key) => { responseHeaders[key] = value })
      res.json({ status: response.status, headers: responseHeaders, body: responseBody })
    } catch (err) {
      res.status(502).json({ error: err.message })
    }
  })

  // DB route — delegates to collection handlers
  app.post('/api/db/:collection', async (req, res) => {
    const { collection } = req.params
    const { action, data } = req.body
    const handler = handlers[collection]
    if (!handler) {
      return res.status(404).json({ error: `unknown collection: ${collection}` })
    }
    try {
      const result = await handler(action, data)
      res.json(result ?? null)
    } catch (err) {
      res.status(500).json({ error: err.message })
    }
  })

  // SPA static files — must come last
  app.use(express.static(STATIC_DIR))
  app.get('*', (_req, res) => res.sendFile(path.join(STATIC_DIR, 'index.html')))

  app.listen(PORT, () => {
    console.log(`FreeTube homeserver listening on port ${PORT}`)
  })
}

main().catch(err => {
  console.error('Failed to start server:', err)
  process.exit(1)
})
