(function (global) {
  'use strict';

  var utils = typeof module !== 'undefined' && module.exports
    ? require('./utils.js')
    : global.DevDetectiveUtils;

  var GITHUB_API_BASE = 'https://api.github.com';
  var DEFAULT_REPOS_PER_PAGE = 100;

  class GitHubApiError extends Error {
    constructor(message, options) {
      super(message);
      this.name = 'GitHubApiError';
      var opts = options || {};
      this.code = opts.code || 'API_ERROR';
      this.status = typeof opts.status === 'number' ? opts.status : null;
      this.resetTime = opts.resetTime || null;
    }
  }

  function getFetchImpl(options) {
    if (options && typeof options.fetchImpl === 'function') {
      return options.fetchImpl;
    }
    if (typeof fetch === 'function') {
      return fetch;
    }
    throw new GitHubApiError('Native Fetch API is unavailable in this environment.', {
      code: 'NETWORK'
    });
  }

  function getHeader(response, headerName) {
    if (!response || !response.headers) {
      return null;
    }
    if (typeof response.headers.get === 'function') {
      return response.headers.get(headerName);
    }
    var lower = headerName.toLowerCase();
    var keys = Object.keys(response.headers);
    for (var i = 0; i < keys.length; i += 1) {
      if (keys[i].toLowerCase() === lower) {
        return response.headers[keys[i]];
      }
    }
    return null;
  }

  async function tryParseJson(response) {
    if (!response) {
      throw new GitHubApiError('Received an empty response from the GitHub API.', {
        code: 'INVALID_RESPONSE'
      });
    }

    try {
      return await response.json();
    } catch (_err) {
      throw new GitHubApiError('Received an invalid JSON response from the GitHub API.', {
        code: 'INVALID_RESPONSE',
        status: typeof response.status === 'number' ? response.status : null
      });
    }
  }

  async function readErrorMessage(response) {
    try {
      var body = await response.json();
      if (body && typeof body.message === 'string' && body.message.trim()) {
        return body.message.trim();
      }
    } catch (_err) {
      // Ignore non-JSON error payloads; caller falls back to friendly message.
    }
    return '';
  }

  function buildReposUrl(reposUrl, perPage) {
    if (!utils.isSafeHttpUrl(reposUrl)) {
      throw new GitHubApiError('Profile did not provide a valid repositories URL.', {
        code: 'INVALID_RESPONSE'
      });
    }

    var parsed = new URL(reposUrl.trim());
    var count = typeof perPage === 'number' && perPage > 0 ? Math.min(Math.floor(perPage), 100) : DEFAULT_REPOS_PER_PAGE;
    parsed.searchParams.set('per_page', String(count));
    parsed.searchParams.set('sort', 'pushed');
    parsed.searchParams.set('direction', 'desc');
    return parsed.href;
  }

  async function requestJson(url, options, context) {
    var opts = options || {};
    var ctx = context || {};
    var fetchFn = getFetchImpl(opts);
    var response;

    try {
      var fetchOptions = {
        headers: {
          Accept: 'application/vnd.github+json'
        }
      };
      if (opts.signal) {
        fetchOptions.signal = opts.signal;
      }
      response = await fetchFn(url, fetchOptions);
    } catch (err) {
      if (err && err.name === 'AbortError') {
        throw err;
      }
      throw new GitHubApiError(
        'Network error: Unable to reach GitHub. Please check your internet connection and try again.',
        { code: 'NETWORK' }
      );
    }

    if (!response || typeof response.ok !== 'boolean') {
      throw new GitHubApiError('Received an invalid response object from the network request.', {
        code: 'INVALID_RESPONSE'
      });
    }

    if (!response.ok) {
      var status = typeof response.status === 'number' ? response.status : null;

      if (status === 404) {
        throw new GitHubApiError(
          ctx.notFoundMessage || 'User Not Found',
          { code: 'NOT_FOUND', status: 404 }
        );
      }

      if (status === 403 || status === 429) {
        var remaining = getHeader(response, 'x-ratelimit-remaining');
        var resetTime = utils.parseRateLimitReset(getHeader(response, 'x-ratelimit-reset'));
        var apiMessage = await readErrorMessage(response);
        var isRateLimit =
          status === 429 ||
          remaining === '0' ||
          /rate limit/i.test(apiMessage);

        if (isRateLimit) {
          var resetHint = resetTime ? ' Try again after ' + resetTime + '.' : ' Please wait a few minutes and try again.';
          throw new GitHubApiError(
            'GitHub API rate limit exceeded (HTTP ' + status + ').' + resetHint,
            { code: 'RATE_LIMIT', status: status, resetTime: resetTime }
          );
        }

        throw new GitHubApiError(
          apiMessage || 'GitHub API access was forbidden (HTTP ' + status + ').',
          { code: 'HTTP_ERROR', status: status, resetTime: resetTime }
        );
      }

      var serverMessage = await readErrorMessage(response);
      throw new GitHubApiError(
        serverMessage || 'GitHub API returned an error (HTTP ' + (status || 'unknown') + ').',
        { code: 'HTTP_ERROR', status: status }
      );
    }

    return tryParseJson(response);
  }

  async function fetchUserProfile(rawUsername, options) {
    var validation = utils.validateUsername(rawUsername);
    if (!validation.valid) {
      throw new GitHubApiError(validation.error, { code: 'VALIDATION' });
    }

    var url = GITHUB_API_BASE + '/users/' + encodeURIComponent(validation.username);
    var data = await requestJson(url, options, {
      notFoundMessage: 'User Not Found'
    });

    if (!data || typeof data !== 'object' || Array.isArray(data) || typeof data.login !== 'string' || !data.login.trim()) {
      throw new GitHubApiError('GitHub returned an invalid user profile payload.', {
        code: 'INVALID_RESPONSE'
      });
    }

    return utils.sanitizeProfile(data);
  }

  async function fetchUserRepositories(reposUrl, options) {
    var opts = options || {};
    var url = buildReposUrl(reposUrl, opts.perPage);
    var data = await requestJson(url, opts, {
      notFoundMessage: 'Repositories not found for this user.'
    });

    if (!Array.isArray(data)) {
      throw new GitHubApiError('GitHub returned an invalid repositories payload.', {
        code: 'INVALID_RESPONSE'
      });
    }

    return data;
  }

  function formatErrorForState(err, fallbackUsername) {
    if (err instanceof GitHubApiError) {
      return {
        message: err.message,
        code: err.code,
        status: err.status,
        resetTime: err.resetTime
      };
    }

    if (err && err.name === 'AbortError') {
      throw err;
    }

    return {
      message: (err && err.message) || ('Failed to load data for ' + (fallbackUsername || 'this user') + '.'),
      code: 'UNKNOWN',
      status: null,
      resetTime: null
    };
  }

  async function fetchBattleComparison(rawUser1, rawUser2, options) {
    var opts = options || {};
    var validation1 = utils.validateUsername(rawUser1);
    var validation2 = utils.validateUsername(rawUser2);

    var safeProfileFetch = async function (validation) {
      if (!validation.valid) {
        return {
          ok: false,
          username: validation.username || '',
          profile: null,
          error: {
            message: validation.error,
            code: 'VALIDATION',
            status: null
          }
        };
      }

      try {
        var profile = await fetchUserProfile(validation.username, opts);
        return {
          ok: true,
          username: profile.login,
          profile: profile,
          error: null
        };
      } catch (err) {
        return {
          ok: false,
          username: validation.username,
          profile: null,
          error: formatErrorForState(err, validation.username)
        };
      }
    };

    // Fetch both profiles concurrently using Promise.all().
    var profileResults = await Promise.all([
      safeProfileFetch(validation1),
      safeProfileFetch(validation2)
    ]);

    var safeReposFetch = async function (profileResult) {
      if (!profileResult.ok) {
        return Object.assign({}, profileResult, {
          repos: [],
          repoCount: 0,
          totalStars: 0,
          totalForks: 0
        });
      }

      try {
        var repos = await fetchUserRepositories(profileResult.profile.reposUrl, opts);
        return {
          ok: true,
          username: profileResult.profile.login,
          profile: profileResult.profile,
          repos: repos,
          repoCount: repos.length,
          totalStars: utils.calculateTotalStars(repos),
          totalForks: utils.calculateTotalForks(repos),
          error: null
        };
      } catch (err) {
        return {
          ok: false,
          username: profileResult.profile.login,
          profile: profileResult.profile,
          repos: [],
          repoCount: 0,
          totalStars: 0,
          totalForks: 0,
          error: formatErrorForState(err, profileResult.profile.login)
        };
      }
    };

    // Fetch both users' repositories concurrently using Promise.all().
    var fullResults = await Promise.all([
      safeReposFetch(profileResults[0]),
      safeReposFetch(profileResults[1])
    ]);

    return utils.compareBattleResults(fullResults[0], fullResults[1]);
  }

  var api = {
    GITHUB_API_BASE: GITHUB_API_BASE,
    DEFAULT_REPOS_PER_PAGE: DEFAULT_REPOS_PER_PAGE,
    GitHubApiError: GitHubApiError,
    buildReposUrl: buildReposUrl,
    requestJson: requestJson,
    fetchUserProfile: fetchUserProfile,
    fetchUserRepositories: fetchUserRepositories,
    fetchBattleComparison: fetchBattleComparison
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.DevDetectiveApi = api;
})(typeof window !== 'undefined' ? window : globalThis);
