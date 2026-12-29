'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const api = require('../js/api.js');

function createMockResponse({ ok = true, status = 200, jsonBody = {}, headers = {}, rejectJson = false }) {
  return {
    ok,
    status,
    headers: {
      get(name) {
        const lower = name.toLowerCase();
        const key = Object.keys(headers).find((k) => k.toLowerCase() === lower);
        return key ? headers[key] : null;
      }
    },
    async json() {
      if (rejectJson) {
        throw new SyntaxError('Unexpected token < in JSON');
      }
      return jsonBody;
    }
  };
}

describe('api.fetchUserProfile', () => {
  it('fetches and sanitizes a valid GitHub user profile', async () => {
    let requestedUrl = '';
    const fetchImpl = async (url) => {
      requestedUrl = url;
      return createMockResponse({
        jsonBody: {
          login: 'octocat',
          name: 'The Octocat',
          avatar_url: 'https://avatars.githubusercontent.com/u/583231?v=4',
          bio: 'GitHub mascot',
          blog: 'https://github.blog',
          created_at: '2011-01-25T18:44:36Z',
          html_url: 'https://github.com/octocat',
          repos_url: 'https://api.github.com/users/octocat/repos',
          public_repos: 8,
          followers: 1000,
          following: 9
        }
      });
    };

    const profile = await api.fetchUserProfile('octocat', { fetchImpl });
    assert.equal(requestedUrl, 'https://api.github.com/users/octocat');
    assert.equal(profile.login, 'octocat');
    assert.equal(profile.name, 'The Octocat');
    assert.equal(profile.formattedJoinDate, '25 Jan 2011');
    assert.equal(profile.blog.url, 'https://github.blog/');
    assert.equal(profile.reposUrl, 'https://api.github.com/users/octocat/repos');
  });

  it('rejects empty username without calling fetch', async () => {
    let called = false;
    const fetchImpl = async () => {
      called = true;
      return createMockResponse({});
    };

    await assert.rejects(
      () => api.fetchUserProfile('   ', { fetchImpl }),
      (err) => err instanceof api.GitHubApiError && err.code === 'VALIDATION'
    );
    assert.equal(called, false);
  });

  it('maps HTTP 404 to User Not Found error', async () => {
    const fetchImpl = async () => createMockResponse({
      ok: false,
      status: 404,
      jsonBody: { message: 'Not Found' }
    });

    await assert.rejects(
      () => api.fetchUserProfile('does-not-exist-user', { fetchImpl }),
      (err) => err instanceof api.GitHubApiError && err.code === 'NOT_FOUND' && err.message === 'User Not Found'
    );
  });

  it('handles HTTP 403 rate limiting and includes reset time', async () => {
    const fetchImpl = async () => createMockResponse({
      ok: false,
      status: 403,
      headers: {
        'x-ratelimit-remaining': '0',
        'x-ratelimit-reset': '1735689600'
      },
      jsonBody: { message: 'API rate limit exceeded' }
    });

    await assert.rejects(
      () => api.fetchUserProfile('octocat', { fetchImpl }),
      (err) =>
        err instanceof api.GitHubApiError &&
        err.code === 'RATE_LIMIT' &&
        err.status === 403 &&
        err.resetTime !== null
    );
  });

  it('handles HTTP 429 rate limiting', async () => {
    const fetchImpl = async () => createMockResponse({
      ok: false,
      status: 429,
      jsonBody: { message: 'Too Many Requests' }
    });

    await assert.rejects(
      () => api.fetchUserProfile('octocat', { fetchImpl }),
      (err) => err instanceof api.GitHubApiError && err.code === 'RATE_LIMIT' && err.status === 429
    );
  });

  it('handles network failures cleanly', async () => {
    const fetchImpl = async () => {
      throw new TypeError('Failed to fetch');
    };

    await assert.rejects(
      () => api.fetchUserProfile('octocat', { fetchImpl }),
      (err) => err instanceof api.GitHubApiError && err.code === 'NETWORK'
    );
  });

  it('handles malformed JSON and invalid profile payloads', async () => {
    const badJsonFetch = async () => createMockResponse({ rejectJson: true });
    await assert.rejects(
      () => api.fetchUserProfile('octocat', { fetchImpl: badJsonFetch }),
      (err) => err instanceof api.GitHubApiError && err.code === 'INVALID_RESPONSE'
    );

    const badShapeFetch = async () => createMockResponse({ jsonBody: { unexpected: true } });
    await assert.rejects(
      () => api.fetchUserProfile('octocat', { fetchImpl: badShapeFetch }),
      (err) => err instanceof api.GitHubApiError && err.code === 'INVALID_RESPONSE'
    );
  });
});

describe('api.fetchUserRepositories', () => {
  it('appends pagination and sort query parameters to repos_url', async () => {
    let requestedUrl = '';
    const fetchImpl = async (url) => {
      requestedUrl = url;
      return createMockResponse({
        jsonBody: [
          { name: 'alpha', pushed_at: '2025-01-01T00:00:00Z', stargazers_count: 10 }
        ]
      });
    };

    const repos = await api.fetchUserRepositories('https://api.github.com/users/octocat/repos', { fetchImpl });
    assert.equal(repos.length, 1);
    assert.match(requestedUrl, /per_page=100/);
    assert.match(requestedUrl, /sort=pushed/);
  });

  it('handles empty repository list and rejects non-array payload', async () => {
    const emptyFetch = async () => createMockResponse({ jsonBody: [] });
    const emptyRepos = await api.fetchUserRepositories('https://api.github.com/users/octocat/repos', { fetchImpl: emptyFetch });
    assert.deepEqual(emptyRepos, []);

    const invalidFetch = async () => createMockResponse({ jsonBody: { message: 'oops' } });
    await assert.rejects(
      () => api.fetchUserRepositories('https://api.github.com/users/octocat/repos', { fetchImpl: invalidFetch }),
      (err) => err instanceof api.GitHubApiError && err.code === 'INVALID_RESPONSE'
    );
  });
});

describe('api.fetchBattleComparison', () => {
  function makeMockFetch(users, reposByUser) {
    const requestedUrls = [];
    const fetchImpl = async (url) => {
      requestedUrls.push(url);
      const userMatch = url.match(/^https:\/\/api\.github\.com\/users\/([^/?]+)$/);
      if (userMatch) {
        const username = decodeURIComponent(userMatch[1]);
        const entry = users[username];
        if (!entry) {
          return createMockResponse({ ok: false, status: 404, jsonBody: { message: 'Not Found' } });
        }
        if (entry.error) {
          return createMockResponse(entry.error);
        }
        return createMockResponse({ jsonBody: entry });
      }

      const repoMatch = url.match(/^https:\/\/api\.github\.com\/users\/([^/?]+)\/repos/);
      if (repoMatch) {
        const username = decodeURIComponent(repoMatch[1]);
        const entry = reposByUser[username];
        if (entry && entry.error) {
          return createMockResponse(entry.error);
        }
        return createMockResponse({ jsonBody: entry || [] });
      }

      return createMockResponse({ ok: false, status: 500, jsonBody: { message: 'Unexpected URL' } });
    };
    return { fetchImpl, requestedUrls };
  }

  it('fetches both profiles and repos via Promise.all and declares winner/loser', async () => {
    const { fetchImpl, requestedUrls } = makeMockFetch(
      {
        alice: { login: 'alice', repos_url: 'https://api.github.com/users/alice/repos', public_repos: 2 },
        bob: { login: 'bob', repos_url: 'https://api.github.com/users/bob/repos', public_repos: 2 }
      },
      {
        alice: [{ stargazers_count: 100 }, { stargazers_count: 50 }],
        bob: [{ stargazers_count: 20 }, { stargazers_count: 15 }]
      }
    );

    const result = await api.fetchBattleComparison('alice', 'bob', { fetchImpl });
    assert.equal(requestedUrls.length, 4);
    assert.equal(result.status, 'complete');
    assert.equal(result.winner, 'alice');
    assert.equal(result.left.totalStars, 150);
    assert.equal(result.left.outcome, 'winner');
    assert.equal(result.right.totalStars, 35);
    assert.equal(result.right.outcome, 'loser');
  });

  it('returns tie status when both users have equal stars', async () => {
    const { fetchImpl } = makeMockFetch(
      {
        devone: { login: 'devone', repos_url: 'https://api.github.com/users/devone/repos' },
        devtwo: { login: 'devtwo', repos_url: 'https://api.github.com/users/devtwo/repos' }
      },
      {
        devone: [{ stargazers_count: 40 }, { stargazers_count: 10 }],
        devtwo: [{ stargazers_count: 50 }]
      }
    );

    const result = await api.fetchBattleComparison('devone', 'devtwo', { fetchImpl });
    assert.equal(result.status, 'complete');
    assert.equal(result.winner, null);
    assert.equal(result.left.outcome, 'tie');
    assert.equal(result.right.outcome, 'tie');
  });

  it('handles partial profile failure (404) without crashing the comparison', async () => {
    const { fetchImpl } = makeMockFetch(
      {
        alice: { login: 'alice', repos_url: 'https://api.github.com/users/alice/repos' }
      },
      {
        alice: [{ stargazers_count: 30 }]
      }
    );

    const result = await api.fetchBattleComparison('alice', 'missing-user', { fetchImpl });
    assert.equal(result.status, 'partial');
    assert.equal(result.left.ok, true);
    assert.equal(result.left.outcome, 'available');
    assert.equal(result.left.totalStars, 30);
    assert.equal(result.right.ok, false);
    assert.equal(result.right.outcome, 'error');
    assert.equal(result.right.error.code, 'NOT_FOUND');
  });

  it('handles partial repository failure (rate limit) without crashing the comparison', async () => {
    const { fetchImpl } = makeMockFetch(
      {
        alice: { login: 'alice', repos_url: 'https://api.github.com/users/alice/repos' },
        bob: { login: 'bob', repos_url: 'https://api.github.com/users/bob/repos' }
      },
      {
        alice: [{ stargazers_count: 12 }],
        bob: {
          error: {
            ok: false,
            status: 403,
            headers: { 'x-ratelimit-remaining': '0' },
            jsonBody: { message: 'API rate limit exceeded' }
          }
        }
      }
    );

    const result = await api.fetchBattleComparison('alice', 'bob', { fetchImpl });
    assert.equal(result.status, 'partial');
    assert.equal(result.left.ok, true);
    assert.equal(result.left.totalStars, 12);
    assert.equal(result.right.ok, false);
    assert.equal(result.right.error.code, 'RATE_LIMIT');
  });
});
