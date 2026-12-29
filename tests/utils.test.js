'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const utils = require('../js/utils.js');

describe('utils.validateUsername', () => {
  it('accepts valid GitHub usernames and trims whitespace / leading @', () => {
    assert.deepEqual(utils.validateUsername('octocat'), {
      valid: true,
      username: 'octocat',
      error: null
    });
    assert.deepEqual(utils.validateUsername('  @torvalds  '), {
      valid: true,
      username: 'torvalds',
      error: null
    });
    assert.equal(utils.validateUsername('a').valid, true);
    assert.equal(utils.validateUsername('my-org-123').valid, true);
  });

  it('rejects empty and whitespace-only usernames', () => {
    const empty = utils.validateUsername('');
    assert.equal(empty.valid, false);
    assert.match(empty.error, /enter a GitHub username/i);

    const spaces = utils.validateUsername('   ');
    assert.equal(spaces.valid, false);
  });

  it('rejects invalid characters and overly long usernames', () => {
    assert.equal(utils.validateUsername('bad user').valid, false);
    assert.equal(utils.validateUsername('-leading').valid, false);
    assert.equal(utils.validateUsername('trailing-').valid, false);
    assert.equal(utils.validateUsername('a'.repeat(40)).valid, false);
  });
});

describe('utils.formatDate', () => {
  it('formats ISO date strings into readable DD Mon YYYY format (UTC)', () => {
    assert.equal(utils.formatDate('2023-01-25T12:34:56Z'), '25 Jan 2023');
    assert.equal(utils.formatDate('2011-01-25T18:44:36Z'), '25 Jan 2011');
    assert.equal(utils.formatDate('2024-12-05T00:00:00Z'), '5 Dec 2024');
  });

  it('returns "Unknown date" for missing or invalid dates', () => {
    assert.equal(utils.formatDate(null), 'Unknown date');
    assert.equal(utils.formatDate(''), 'Unknown date');
    assert.equal(utils.formatDate('not-a-date'), 'Unknown date');
  });
});

describe('utils.normalizeBlogUrl', () => {
  it('normalizes bare domains and preserves https/http URLs', () => {
    assert.deepEqual(utils.normalizeBlogUrl('github.blog'), {
      url: 'https://github.blog/',
      label: 'github.blog'
    });
    assert.deepEqual(utils.normalizeBlogUrl('https://example.com/portfolio/'), {
      url: 'https://example.com/portfolio/',
      label: 'example.com/portfolio'
    });
  });

  it('rejects empty strings and unsafe URL schemes', () => {
    assert.equal(utils.normalizeBlogUrl(''), null);
    assert.equal(utils.normalizeBlogUrl('   '), null);
    assert.equal(utils.normalizeBlogUrl('javascript:alert(1)'), null);
    assert.equal(utils.normalizeBlogUrl('data:text/html,hello'), null);
  });
});

describe('utils.sanitizeProfile', () => {
  it('handles missing or null profile fields without crashing', () => {
    const profile = utils.sanitizeProfile({
      login: 'minimal-user',
      name: null,
      avatar_url: null,
      bio: null,
      blog: '',
      created_at: null,
      public_repos: null,
      followers: undefined,
      following: -5,
      repos_url: null,
      html_url: null
    });

    assert.equal(profile.login, 'minimal-user');
    assert.equal(profile.name, 'minimal-user');
    assert.equal(profile.hasCustomName, false);
    assert.equal(profile.avatarUrl, utils.DEFAULT_AVATAR_PATH);
    assert.equal(profile.bio, null);
    assert.equal(profile.blog, null);
    assert.equal(profile.formattedJoinDate, 'Unknown date');
    assert.equal(profile.publicRepos, 0);
    assert.equal(profile.followers, 0);
    assert.equal(profile.following, 0);
    assert.equal(profile.htmlUrl, 'https://github.com/minimal-user');
    assert.equal(profile.reposUrl, 'https://api.github.com/users/minimal-user/repos');
  });
});

describe('utils.getLatestRepositories', () => {
  it('returns the five latest repositories sorted by pushed_at (with fallbacks) without mutating input', () => {
    const input = [
      { name: 'repo-1', pushed_at: '2021-01-01T00:00:00Z', stargazers_count: 1 },
      { name: 'repo-2', pushed_at: '2025-05-10T00:00:00Z', stargazers_count: 20, language: 'JavaScript' },
      { name: 'repo-3', updated_at: '2024-03-15T00:00:00Z', stargazers_count: 5, description: 'Fallback date' },
      { name: 'repo-4', pushed_at: '2026-01-20T00:00:00Z', stargazers_count: 42, forks_count: 7 },
      { name: 'repo-5', pushed_at: '2023-08-08T00:00:00Z', stargazers_count: 3 },
      { name: 'repo-6', created_at: '2025-01-01T00:00:00Z', stargazers_count: 10 },
      { name: 'repo-7', pushed_at: '2022-06-06T00:00:00Z', stargazers_count: 2 }
    ];

    const latest = utils.getLatestRepositories(input, 5);
    assert.equal(latest.length, 5);
    assert.deepEqual(
      latest.map((r) => r.name),
      ['repo-4', 'repo-2', 'repo-6', 'repo-3', 'repo-5']
    );
    assert.equal(latest[0].updatedDate, '20 Jan 2026');
    assert.equal(latest[0].stars, 42);
    assert.equal(latest[0].forks, 7);
    assert.equal(input[0].name, 'repo-1');
  });

  it('handles empty or non-array repository lists gracefully', () => {
    assert.deepEqual(utils.getLatestRepositories([]), []);
    assert.deepEqual(utils.getLatestRepositories(null), []);
    assert.deepEqual(utils.getLatestRepositories(undefined), []);
  });
});

describe('utils.calculateTotalStars and compareBattleResults', () => {
  it('sums stargazers_count safely using reduce semantics', () => {
    const repos = [
      { stargazers_count: 10 },
      { stargazers_count: 25 },
      { stargazers_count: null },
      { stargazers_count: -3 },
      { stargazers_count: '5' },
      null
    ];
    assert.equal(utils.calculateTotalStars(repos), 40);
    assert.equal(utils.calculateTotalStars([]), 0);
    assert.equal(utils.calculateTotalStars(null), 0);
  });

  it('identifies winner and loser correctly', () => {
    const alice = { ok: true, username: 'alice', profile: { login: 'alice' }, totalStars: 120 };
    const bob = { ok: true, username: 'bob', profile: { login: 'bob' }, totalStars: 45 };

    const result = utils.compareBattleResults(alice, bob);
    assert.equal(result.status, 'complete');
    assert.equal(result.winner, 'alice');
    assert.equal(result.left.outcome, 'winner');
    assert.equal(result.right.outcome, 'loser');
    assert.match(result.summary, /alice wins by 75 stars/i);
  });

  it('handles right-side winner correctly', () => {
    const alice = { ok: true, username: 'alice', profile: { login: 'alice' }, totalStars: 5 };
    const bob = { ok: true, username: 'bob', profile: { login: 'bob' }, totalStars: 6 };

    const result = utils.compareBattleResults(alice, bob);
    assert.equal(result.winner, 'bob');
    assert.equal(result.left.outcome, 'loser');
    assert.equal(result.right.outcome, 'winner');
    assert.match(result.summary, /bob wins by 1 star!/i);
  });

  it('identifies ties neutrally', () => {
    const alice = { ok: true, username: 'alice', profile: { login: 'alice' }, totalStars: 30 };
    const bob = { ok: true, username: 'bob', profile: { login: 'bob' }, totalStars: 30 };

    const result = utils.compareBattleResults(alice, bob);
    assert.equal(result.status, 'complete');
    assert.equal(result.winner, null);
    assert.equal(result.left.outcome, 'tie');
    assert.equal(result.right.outcome, 'tie');
    assert.match(result.summary, /tie/i);
  });

  it('handles partial and double failures without crashing', () => {
    const alice = { ok: true, username: 'alice', profile: { login: 'alice' }, totalStars: 10 };
    const failed = { ok: false, username: 'ghost', profile: null, error: { message: 'User Not Found' } };

    const partial = utils.compareBattleResults(alice, failed);
    assert.equal(partial.status, 'partial');
    assert.equal(partial.left.outcome, 'available');
    assert.equal(partial.right.outcome, 'error');

    const bothFailed = utils.compareBattleResults(failed, failed);
    assert.equal(bothFailed.status, 'error');
    assert.equal(bothFailed.left.outcome, 'error');
    assert.equal(bothFailed.right.outcome, 'error');
  });
});
