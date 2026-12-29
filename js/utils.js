(function (global) {
  'use strict';

  var MONTH_NAMES = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
  ];

  var DEFAULT_AVATAR_PATH = 'assets/images/default-avatar.svg';

  var LANGUAGE_COLORS = {
    JavaScript: '#f1e05a',
    TypeScript: '#3178c6',
    Python: '#3572a5',
    HTML: '#e34c26',
    CSS: '#563d7c',
    Java: '#b07219',
    C: '#8b949e',
    'C++': '#f34b7d',
    'C#': '#178600',
    Go: '#00add8',
    Rust: '#dea584',
    Ruby: '#cc342d',
    PHP: '#4f5d95',
    Swift: '#f05138',
    Kotlin: '#a97bff',
    Shell: '#89e051',
    Vue: '#41b883',
    Dart: '#00b4ab',
    SQL: '#e38c00',
    Markdown: '#64748b'
  };

  function normalizeUsername(raw) {
    if (typeof raw !== 'string') {
      return '';
    }
    return raw.trim().replace(/^@+/, '');
  }

  function validateUsername(raw) {
    var username = normalizeUsername(raw);

    if (!username) {
      return {
        valid: false,
        username: '',
        error: 'Please enter a GitHub username.'
      };
    }

    if (username.length > 39) {
      return {
        valid: false,
        username: username,
        error: 'GitHub usernames must be 39 characters or fewer.'
      };
    }

    var githubUsernamePattern = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;
    if (!githubUsernamePattern.test(username)) {
      return {
        valid: false,
        username: username,
        error: 'Username may only contain letters, numbers, and single hyphens, and cannot start or end with a hyphen.'
      };
    }

    return {
      valid: true,
      username: username,
      error: null
    };
  }

  function formatDate(isoString) {
    if (!isoString || typeof isoString !== 'string') {
      return 'Unknown date';
    }

    var date = new Date(isoString);
    if (Number.isNaN(date.getTime())) {
      return 'Unknown date';
    }

    var day = String(date.getUTCDate());
    var month = MONTH_NAMES[date.getUTCMonth()];
    var year = date.getUTCFullYear();
    return day + ' ' + month + ' ' + year;
  }

  function toNonNegativeInteger(value) {
    var num = Number(value);
    if (!Number.isFinite(num) || num < 0) {
      return 0;
    }
    return Math.floor(num);
  }

  function formatNumber(value) {
    return toNonNegativeInteger(value).toLocaleString('en-US');
  }

  function isSafeHttpUrl(candidate) {
    if (typeof candidate !== 'string' || !candidate.trim()) {
      return false;
    }
    try {
      var parsed = new URL(candidate.trim());
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch (_err) {
      return false;
    }
  }

  function normalizeBlogUrl(rawUrl) {
    if (typeof rawUrl !== 'string') {
      return null;
    }

    var trimmed = rawUrl.trim();
    if (!trimmed) {
      return null;
    }

    // Reject explicit non-HTTP(S) schemes like javascript:, data:, vbscript:
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
      return null;
    }

    var candidate = /^https?:\/\//i.test(trimmed) ? trimmed : 'https://' + trimmed;
    try {
      var parsed = new URL(candidate);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return null;
      }
      var cleanLabel = trimmed.replace(/^https?:\/\//i, '').replace(/\/$/, '');
      return {
        url: parsed.href,
        label: cleanLabel || parsed.hostname
      };
    } catch (_err) {
      return null;
    }
  }

  function sanitizeProfile(raw) {
    if (!raw || typeof raw !== 'object') {
      return null;
    }

    var login = typeof raw.login === 'string' && raw.login.trim()
      ? raw.login.trim()
      : 'unknown';

    var name = typeof raw.name === 'string' && raw.name.trim()
      ? raw.name.trim()
      : login;

    var avatarUrl = isSafeHttpUrl(raw.avatar_url)
      ? raw.avatar_url.trim()
      : DEFAULT_AVATAR_PATH;

    var bio = typeof raw.bio === 'string' && raw.bio.trim()
      ? raw.bio.trim()
      : null;

    var createdAt = typeof raw.created_at === 'string' && raw.created_at.trim()
      ? raw.created_at.trim()
      : null;

    var htmlUrl = isSafeHttpUrl(raw.html_url)
      ? raw.html_url.trim()
      : 'https://github.com/' + encodeURIComponent(login);

    var reposUrl = isSafeHttpUrl(raw.repos_url)
      ? raw.repos_url.trim()
      : 'https://api.github.com/users/' + encodeURIComponent(login) + '/repos';

    var location = typeof raw.location === 'string' && raw.location.trim()
      ? raw.location.trim()
      : null;

    var company = typeof raw.company === 'string' && raw.company.trim()
      ? raw.company.trim()
      : null;

    return {
      login: login,
      name: name,
      hasCustomName: Boolean(typeof raw.name === 'string' && raw.name.trim()),
      avatarUrl: avatarUrl,
      bio: bio,
      createdAt: createdAt,
      formattedJoinDate: formatDate(createdAt),
      blog: normalizeBlogUrl(raw.blog),
      htmlUrl: htmlUrl,
      reposUrl: reposUrl,
      publicRepos: toNonNegativeInteger(raw.public_repos),
      followers: toNonNegativeInteger(raw.followers),
      following: toNonNegativeInteger(raw.following),
      location: location,
      company: company
    };
  }

  function getRepoSortDateString(repo) {
    if (!repo || typeof repo !== 'object') {
      return null;
    }
    // pushed_at reflects the latest commit/push; fall back to updated_at then created_at.
    var candidate = repo.pushed_at || repo.updated_at || repo.created_at;
    return typeof candidate === 'string' && candidate.trim() ? candidate.trim() : null;
  }

  function getRepoSortTimestamp(repo) {
    var dateString = getRepoSortDateString(repo);
    if (!dateString) {
      return 0;
    }
    var timestamp = Date.parse(dateString);
    return Number.isNaN(timestamp) ? 0 : timestamp;
  }

  function sanitizeRepository(repo) {
    if (!repo || typeof repo !== 'object') {
      return null;
    }

    var name = typeof repo.name === 'string' && repo.name.trim()
      ? repo.name.trim()
      : 'Untitled Repository';

    var description = typeof repo.description === 'string' && repo.description.trim()
      ? repo.description.trim()
      : null;

    var language = typeof repo.language === 'string' && repo.language.trim()
      ? repo.language.trim()
      : null;

    var rawUpdatedDate = getRepoSortDateString(repo);

    return {
      name: name,
      description: description,
      language: language,
      languageColor: getLanguageColor(language),
      stars: toNonNegativeInteger(repo.stargazers_count),
      forks: toNonNegativeInteger(repo.forks_count),
      htmlUrl: isSafeHttpUrl(repo.html_url) ? repo.html_url.trim() : null,
      rawUpdatedDate: rawUpdatedDate,
      updatedDate: formatDate(rawUpdatedDate)
    };
  }

  function getLatestRepositories(repos, limit) {
    if (!Array.isArray(repos) || repos.length === 0) {
      return [];
    }

    var maxCount = typeof limit === 'number' && limit > 0 ? Math.floor(limit) : 5;

    return repos
      .filter(function (repo) {
        return repo && typeof repo === 'object';
      })
      .slice()
      .sort(function (a, b) {
        return getRepoSortTimestamp(b) - getRepoSortTimestamp(a);
      })
      .slice(0, maxCount)
      .map(sanitizeRepository)
      .filter(Boolean);
  }

  function calculateTotalStars(repos) {
    if (!Array.isArray(repos)) {
      return 0;
    }

    return repos.reduce(function (total, repo) {
      if (!repo || typeof repo !== 'object') {
        return total;
      }
      return total + toNonNegativeInteger(repo.stargazers_count);
    }, 0);
  }

  function calculateTotalForks(repos) {
    if (!Array.isArray(repos)) {
      return 0;
    }

    return repos.reduce(function (total, repo) {
      if (!repo || typeof repo !== 'object') {
        return total + 0;
      }
      return total + toNonNegativeInteger(repo.forks_count);
    }, 0);
  }

  function compareBattleResults(left, right) {
    var leftOk = Boolean(left && left.ok);
    var rightOk = Boolean(right && right.ok);

    if (!leftOk && !rightOk) {
      return {
        status: 'error',
        summary: 'Unable to complete the comparison because both lookups failed.',
        winner: null,
        left: Object.assign({}, left, { outcome: 'error' }),
        right: Object.assign({}, right, { outcome: 'error' })
      };
    }

    if (leftOk && !rightOk) {
      return {
        status: 'partial',
        summary: 'Partial comparison: ' + left.profile.login + ' loaded, but ' + (right.username || 'challenger 2') + ' could not be retrieved.',
        winner: null,
        left: Object.assign({}, left, { outcome: 'available' }),
        right: Object.assign({}, right, { outcome: 'error' })
      };
    }

    if (!leftOk && rightOk) {
      return {
        status: 'partial',
        summary: 'Partial comparison: ' + right.profile.login + ' loaded, but ' + (left.username || 'challenger 1') + ' could not be retrieved.',
        winner: null,
        left: Object.assign({}, left, { outcome: 'error' }),
        right: Object.assign({}, right, { outcome: 'available' })
      };
    }

    var leftStars = toNonNegativeInteger(left.totalStars);
    var rightStars = toNonNegativeInteger(right.totalStars);

    if (leftStars > rightStars) {
      var leftDiff = leftStars - rightStars;
      return {
        status: 'complete',
        summary: left.profile.login + ' wins by ' + formatNumber(leftDiff) + ' ' + (leftDiff === 1 ? 'star' : 'stars') + '!',
        winner: left.profile.login,
        left: Object.assign({}, left, { outcome: 'winner' }),
        right: Object.assign({}, right, { outcome: 'loser' })
      };
    }

    if (rightStars > leftStars) {
      var rightDiff = rightStars - leftStars;
      return {
        status: 'complete',
        summary: right.profile.login + ' wins by ' + formatNumber(rightDiff) + ' ' + (rightDiff === 1 ? 'star' : 'stars') + '!',
        winner: right.profile.login,
        left: Object.assign({}, left, { outcome: 'loser' }),
        right: Object.assign({}, right, { outcome: 'winner' })
      };
    }

    return {
      status: 'complete',
      summary: 'It is a tie! Both developers have ' + formatNumber(leftStars) + ' ' + (leftStars === 1 ? 'star' : 'stars') + '.',
      winner: null,
      left: Object.assign({}, left, { outcome: 'tie' }),
      right: Object.assign({}, right, { outcome: 'tie' })
    };
  }

  function getLanguageColor(language) {
    if (!language || typeof language !== 'string') {
      return '#64748b';
    }
    return LANGUAGE_COLORS[language] || '#64748b';
  }

  function parseRateLimitReset(resetHeader) {
    if (!resetHeader) {
      return null;
    }
    var epochSeconds = Number(resetHeader);
    if (!Number.isFinite(epochSeconds) || epochSeconds <= 0) {
      return null;
    }
    var resetDate = new Date(epochSeconds * 1000);
    if (Number.isNaN(resetDate.getTime())) {
      return null;
    }
    return resetDate.toUTCString();
  }

  var api = {
    DEFAULT_AVATAR_PATH: DEFAULT_AVATAR_PATH,
    normalizeUsername: normalizeUsername,
    validateUsername: validateUsername,
    formatDate: formatDate,
    formatNumber: formatNumber,
    isSafeHttpUrl: isSafeHttpUrl,
    normalizeBlogUrl: normalizeBlogUrl,
    sanitizeProfile: sanitizeProfile,
    sanitizeRepository: sanitizeRepository,
    getRepoSortDateString: getRepoSortDateString,
    getRepoSortTimestamp: getRepoSortTimestamp,
    getLatestRepositories: getLatestRepositories,
    calculateTotalStars: calculateTotalStars,
    calculateTotalForks: calculateTotalForks,
    compareBattleResults: compareBattleResults,
    getLanguageColor: getLanguageColor,
    parseRateLimitReset: parseRateLimitReset
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.DevDetectiveUtils = api;
})(typeof window !== 'undefined' ? window : globalThis);
