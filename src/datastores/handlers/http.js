import { DBActions } from '../../constants'

function dbCall(collection, action, data) {
  return fetch(`/api/db/${collection}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, data })
  }).then(r => r.json())
}

class Settings {
  static find() {
    return dbCall('settings', DBActions.GENERAL.FIND)
  }

  static upsert(_id, value) {
    return dbCall('settings', DBActions.GENERAL.UPSERT, { _id, value })
  }
}

class History {
  static find() {
    return dbCall('history', DBActions.GENERAL.FIND)
  }

  static upsert(record) {
    return dbCall('history', DBActions.GENERAL.UPSERT, record)
  }

  static overwrite(records) {
    return dbCall('history', DBActions.GENERAL.OVERWRITE, records)
  }

  static updateWatchProgress(videoId, watchProgress) {
    return dbCall('history', DBActions.HISTORY.UPDATE_WATCH_PROGRESS, { videoId, watchProgress })
  }

  static updateLastViewedPlaylist(videoId, lastViewedPlaylistId, lastViewedPlaylistType, lastViewedPlaylistItemId) {
    return dbCall('history', DBActions.HISTORY.UPDATE_PLAYLIST, { videoId, lastViewedPlaylistId, lastViewedPlaylistType, lastViewedPlaylistItemId })
  }

  static delete(videoId) {
    return dbCall('history', DBActions.GENERAL.DELETE, videoId)
  }

  static deleteAll() {
    return dbCall('history', DBActions.GENERAL.DELETE_ALL)
  }
}

class Profiles {
  static create(profile) {
    return dbCall('profiles', DBActions.GENERAL.CREATE, profile)
  }

  static find() {
    return dbCall('profiles', DBActions.GENERAL.FIND)
  }

  static upsert(profile) {
    return dbCall('profiles', DBActions.GENERAL.UPSERT, profile)
  }

  static addChannelToProfiles(channel, profileIds) {
    return dbCall('profiles', DBActions.PROFILES.ADD_CHANNEL, { channel, profileIds })
  }

  static removeChannelFromProfiles(channelId, profileIds) {
    return dbCall('profiles', DBActions.PROFILES.REMOVE_CHANNEL, { channelId, profileIds })
  }

  static delete(id) {
    return dbCall('profiles', DBActions.GENERAL.DELETE, id)
  }
}

class Playlists {
  static create(playlists) {
    return dbCall('playlists', DBActions.GENERAL.CREATE, playlists)
  }

  static find() {
    return dbCall('playlists', DBActions.GENERAL.FIND)
  }

  static upsert(playlist) {
    return dbCall('playlists', DBActions.GENERAL.UPSERT, playlist)
  }

  static upsertVideoByPlaylistId(_id, lastUpdatedAt, videoData) {
    return dbCall('playlists', DBActions.PLAYLISTS.UPSERT_VIDEO, { _id, lastUpdatedAt, videoData })
  }

  static upsertVideosByPlaylistId(_id, lastUpdatedAt, videos) {
    return dbCall('playlists', DBActions.PLAYLISTS.UPSERT_VIDEOS, { _id, lastUpdatedAt, videos })
  }

  static delete(_id) {
    return dbCall('playlists', DBActions.GENERAL.DELETE, _id)
  }

  static deleteVideoIdByPlaylistId(_id, lastUpdatedAt, videoId, playlistItemId) {
    return dbCall('playlists', DBActions.PLAYLISTS.DELETE_VIDEO_ID, { _id, lastUpdatedAt, videoId, playlistItemId })
  }

  static deleteVideoIdsByPlaylistId(_id, lastUpdatedAt, playlistItemIds) {
    return dbCall('playlists', DBActions.PLAYLISTS.DELETE_VIDEO_IDS, { _id, lastUpdatedAt, playlistItemIds })
  }

  static deleteAllVideosByPlaylistId(_id) {
    return dbCall('playlists', DBActions.PLAYLISTS.DELETE_ALL_VIDEOS, _id)
  }

  static deleteMultiple(ids) {
    return dbCall('playlists', DBActions.GENERAL.DELETE_MULTIPLE, ids)
  }

  static deleteAll() {
    return dbCall('playlists', DBActions.GENERAL.DELETE_ALL)
  }
}

class SearchHistory {
  static find() {
    return dbCall('searchHistory', DBActions.GENERAL.FIND)
  }

  static upsert(searchHistoryEntry) {
    return dbCall('searchHistory', DBActions.GENERAL.UPSERT, searchHistoryEntry)
  }

  static overwrite(records) {
    return dbCall('searchHistory', DBActions.GENERAL.OVERWRITE, records)
  }

  static delete(_id) {
    return dbCall('searchHistory', DBActions.GENERAL.DELETE, _id)
  }

  static deleteAll() {
    return dbCall('searchHistory', DBActions.GENERAL.DELETE_ALL)
  }
}

class SubscriptionCache {
  static find() {
    return dbCall('subscriptionCache', DBActions.GENERAL.FIND)
  }

  static updateVideosByChannelId(channelId, entries, timestamp) {
    return dbCall('subscriptionCache', DBActions.SUBSCRIPTION_CACHE.UPDATE_VIDEOS_BY_CHANNEL, { channelId, entries, timestamp })
  }

  static updateLiveStreamsByChannelId(channelId, entries, timestamp) {
    return dbCall('subscriptionCache', DBActions.SUBSCRIPTION_CACHE.UPDATE_LIVE_STREAMS_BY_CHANNEL, { channelId, entries, timestamp })
  }

  static updateShortsByChannelId(channelId, entries, timestamp) {
    return dbCall('subscriptionCache', DBActions.SUBSCRIPTION_CACHE.UPDATE_SHORTS_BY_CHANNEL, { channelId, entries, timestamp })
  }

  static updateShortsWithChannelPageShortsByChannelId(channelId, entries) {
    return dbCall('subscriptionCache', DBActions.SUBSCRIPTION_CACHE.UPDATE_SHORTS_WITH_CHANNEL_PAGE_SHORTS_BY_CHANNEL, { channelId, entries })
  }

  static updateCommunityPostsByChannelId(channelId, entries, timestamp) {
    return dbCall('subscriptionCache', DBActions.SUBSCRIPTION_CACHE.UPDATE_COMMUNITY_POSTS_BY_CHANNEL, { channelId, entries, timestamp })
  }

  static deleteMultipleChannels(channelIds) {
    return dbCall('subscriptionCache', DBActions.GENERAL.DELETE_MULTIPLE, channelIds)
  }

  static deleteAll() {
    return dbCall('subscriptionCache', DBActions.GENERAL.DELETE_ALL)
  }
}

export {
  Settings as settings,
  History as history,
  Profiles as profiles,
  Playlists as playlists,
  SearchHistory as searchHistory,
  SubscriptionCache as subscriptionCache,
}
