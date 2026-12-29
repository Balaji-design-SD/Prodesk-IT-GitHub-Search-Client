(function () {
  'use strict';

  var utils = window.DevDetectiveUtils;
  var api = window.DevDetectiveApi;

  var dom = {
    modeSearchBtn: document.getElementById('mode-search-btn'),
    modeBattleBtn: document.getElementById('mode-battle-btn'),
    searchModeView: document.getElementById('search-mode-view'),
    battleModeView: document.getElementById('battle-mode-view'),

    searchForm: document.getElementById('search-form'),
    usernameInput: document.getElementById('username-input'),
    searchSubmitBtn: document.getElementById('search-submit-btn'),
    searchClearBtn: document.getElementById('search-clear-btn'),
    searchLoading: document.getElementById('search-loading'),
    searchLoadingText: document.getElementById('search-loading-text'),
    searchError: document.getElementById('search-error'),
    searchErrorTitle: document.getElementById('search-error-title'),
    searchErrorMessage: document.getElementById('search-error-message'),
    searchEmptyState: document.getElementById('search-empty-state'),

    profileSection: document.getElementById('profile-section'),
    reposSection: document.getElementById('repos-section'),
    reposCount: document.getElementById('repos-count'),
    reposLoading: document.getElementById('repos-loading'),
    reposError: document.getElementById('repos-error'),
    reposErrorTitle: document.getElementById('repos-error-title'),
    reposErrorMessage: document.getElementById('repos-error-message'),
    reposEmpty: document.getElementById('repos-empty'),
    reposGrid: document.getElementById('repos-grid'),

    battleForm: document.getElementById('battle-form'),
    battleUser1: document.getElementById('battle-user-1'),
    battleUser2: document.getElementById('battle-user-2'),
    battleSubmitBtn: document.getElementById('battle-submit-btn'),
    battleResetBtn: document.getElementById('battle-reset-btn'),
    battleLoading: document.getElementById('battle-loading'),
    battleError: document.getElementById('battle-error'),
    battleErrorTitle: document.getElementById('battle-error-title'),
    battleErrorMessage: document.getElementById('battle-error-message'),
    battleSummary: document.getElementById('battle-summary'),
    battleResults: document.getElementById('battle-results')
  };

  var searchController = null;
  var battleController = null;
  var searchRequestId = 0;
  var battleRequestId = 0;

  function createElement(tag, className, text) {
    var el = document.createElement(tag);
    if (className) {
      el.className = className;
    }
    if (text !== undefined && text !== null) {
      el.textContent = text;
    }
    return el;
  }

  function createSvgIcon(pathData, viewBox) {
    var svgNS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', viewBox || '0 0 24 24');
    svg.setAttribute('width', '15');
    svg.setAttribute('height', '15');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');

    var paths = Array.isArray(pathData) ? pathData : [pathData];
    paths.forEach(function (d) {
      var path = document.createElementNS(svgNS, 'path');
      path.setAttribute('d', d);
      svg.appendChild(path);
    });

    return svg;
  }

  function getErrorTitle(error) {
    if (!error) {
      return 'Something went wrong';
    }
    switch (error.code) {
      case 'NOT_FOUND':
        return 'User Not Found';
      case 'RATE_LIMIT':
        return 'API Rate Limit Reached';
      case 'NETWORK':
        return 'Network Error';
      case 'VALIDATION':
        return 'Invalid Username';
      case 'INVALID_RESPONSE':
        return 'Invalid API Response';
      default:
        return 'Request Failed';
    }
  }

  function setMode(mode) {
    var isBattle = mode === 'battle';

    dom.modeSearchBtn.classList.toggle('is-active', !isBattle);
    dom.modeSearchBtn.setAttribute('aria-pressed', String(!isBattle));

    dom.modeBattleBtn.classList.toggle('is-active', isBattle);
    dom.modeBattleBtn.setAttribute('aria-pressed', String(isBattle));

    dom.searchModeView.hidden = isBattle;
    dom.battleModeView.hidden = !isBattle;

    if (isBattle) {
      dom.battleUser1.focus();
    } else {
      dom.usernameInput.focus();
    }
  }

  function showBanner(bannerEl, titleEl, messageEl, title, message, variant) {
    if (titleEl) {
      titleEl.textContent = title;
    }
    if (messageEl) {
      messageEl.textContent = message;
    }
    if (variant) {
      bannerEl.classList.remove('error-banner', 'warning-banner', 'winner-banner', 'tie-banner');
      bannerEl.classList.add(variant);
    }
    bannerEl.hidden = false;
  }

  function clearSearchResults() {
    dom.searchError.hidden = true;
    dom.profileSection.hidden = true;
    dom.profileSection.textContent = '';
    dom.reposSection.hidden = true;
    dom.reposLoading.hidden = true;
    dom.reposError.hidden = true;
    dom.reposEmpty.hidden = true;
    dom.reposGrid.textContent = '';
    dom.reposCount.textContent = '';
  }

  function resetSearchView() {
    if (searchController) {
      searchController.abort();
      searchController = null;
    }
    searchRequestId += 1;
    dom.usernameInput.value = '';
    dom.searchLoading.hidden = true;
    dom.searchSubmitBtn.disabled = false;
    clearSearchResults();
    dom.searchEmptyState.hidden = false;
    dom.usernameInput.focus();
  }

  function createAvatarImage(avatarUrl, altText, className) {
    var img = createElement('img', className);
    img.src = avatarUrl || utils.DEFAULT_AVATAR_PATH;
    img.alt = altText;
    img.loading = 'lazy';
    img.addEventListener('error', function onAvatarError() {
      img.removeEventListener('error', onAvatarError);
      img.src = utils.DEFAULT_AVATAR_PATH;
    });
    return img;
  }

  function renderProfile(profile) {
    dom.profileSection.textContent = '';

    var avatar = createAvatarImage(
      profile.avatarUrl,
      profile.login + ' GitHub avatar',
      'profile-avatar'
    );

    var body = createElement('div', 'profile-body');

    var header = createElement('div', 'profile-header');
    var identity = createElement('div', 'profile-identity');
    var nameEl = createElement('h2', 'profile-name', profile.name);
    var usernameLink = createElement('a', 'profile-username', '@' + profile.login);
    usernameLink.href = profile.htmlUrl;
    usernameLink.target = '_blank';
    usernameLink.rel = 'noopener noreferrer';

    identity.appendChild(nameEl);
    identity.appendChild(usernameLink);

    var joinedEl = createElement('p', 'profile-joined', 'Joined ' + profile.formattedJoinDate);

    header.appendChild(identity);
    header.appendChild(joinedEl);

    var bioEl = createElement(
      'p',
      profile.bio ? 'profile-bio' : 'profile-bio is-empty',
      profile.bio || 'This profile has no bio.'
    );

    var stats = createElement('div', 'profile-stats');
    [
      { label: 'Public Repos', value: utils.formatNumber(profile.publicRepos) },
      { label: 'Followers', value: utils.formatNumber(profile.followers) },
      { label: 'Following', value: utils.formatNumber(profile.following) }
    ].forEach(function (item) {
      var stat = createElement('div', 'stat-item');
      stat.appendChild(createElement('span', 'stat-label', item.label));
      stat.appendChild(createElement('span', 'stat-value', item.value));
      stats.appendChild(stat);
    });

    var meta = createElement('div', 'profile-meta');

    // Portfolio / Blog URL
    var blogItem = createElement('div', profile.blog ? 'meta-item' : 'meta-item is-unavailable');
    var blogIcon = createElement('span', 'meta-icon');
    blogIcon.appendChild(createSvgIcon([
      'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71',
      'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71'
    ]));
    blogItem.appendChild(blogIcon);

    if (profile.blog) {
      var blogLink = createElement('a', '', profile.blog.label);
      blogLink.href = profile.blog.url;
      blogLink.target = '_blank';
      blogLink.rel = 'noopener noreferrer';
      blogItem.appendChild(blogLink);
    } else {
      blogItem.appendChild(createElement('span', '', 'Portfolio / blog not provided'));
    }
    meta.appendChild(blogItem);

    // Optional location
    if (profile.location) {
      var locationItem = createElement('div', 'meta-item');
      var locationIcon = createElement('span', 'meta-icon');
      locationIcon.appendChild(createSvgIcon([
        'M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 1 1 18 0z',
        'M12 10m-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0'
      ]));
      locationItem.appendChild(locationIcon);
      locationItem.appendChild(createElement('span', '', profile.location));
      meta.appendChild(locationItem);
    }

    // Optional company
    if (profile.company) {
      var companyItem = createElement('div', 'meta-item');
      var companyIcon = createElement('span', 'meta-icon');
      companyIcon.appendChild(createSvgIcon([
        'M3 21h18',
        'M5 21V7l7-4 7 4v14',
        'M9 9h1m4 0h1m-6 4h1m4 0h1'
      ]));
      companyItem.appendChild(companyIcon);
      companyItem.appendChild(createElement('span', '', profile.company));
      meta.appendChild(companyItem);
    }

    body.appendChild(header);
    body.appendChild(bioEl);
    body.appendChild(stats);
    body.appendChild(meta);

    dom.profileSection.appendChild(avatar);
    dom.profileSection.appendChild(body);
    dom.profileSection.hidden = false;
  }

  function renderRepositories(repos, totalPublicRepos) {
    dom.reposGrid.textContent = '';
    dom.reposError.hidden = true;
    dom.reposLoading.hidden = true;

    var latest = utils.getLatestRepositories(repos, 5);
    if (latest.length === 0) {
      dom.reposCount.textContent = '0 repositories';
      dom.reposEmpty.hidden = false;
      dom.reposSection.hidden = false;
      return;
    }

    dom.reposEmpty.hidden = true;
    var totalAvailable = Math.max(repos.length, totalPublicRepos || 0);
    dom.reposCount.textContent = 'Showing latest ' + latest.length + ' of ' + utils.formatNumber(totalAvailable);

    latest.forEach(function (repo) {
      var card = createElement('article', 'repo-card');

      var header = createElement('div', 'repo-header');
      if (repo.htmlUrl) {
        var link = createElement('a', 'repo-name', repo.name);
        link.href = repo.htmlUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        header.appendChild(link);
      } else {
        header.appendChild(createElement('span', 'repo-name', repo.name));
      }

      header.appendChild(createElement('span', 'repo-updated', 'Updated ' + repo.updatedDate));

      var desc = createElement(
        'p',
        repo.description ? 'repo-description' : 'repo-description is-empty',
        repo.description || 'No description provided.'
      );

      var footer = createElement('div', 'repo-footer');

      var langMetric = createElement('span', 'repo-metric');
      var dot = createElement('span', 'lang-dot');
      dot.style.backgroundColor = repo.languageColor;
      langMetric.appendChild(dot);
      langMetric.appendChild(document.createTextNode(repo.language || 'Unspecified'));
      footer.appendChild(langMetric);

      var starMetric = createElement('span', 'repo-metric');
      starMetric.setAttribute('aria-label', repo.stars + ' stars');
      starMetric.appendChild(createSvgIcon('M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z'));
      starMetric.appendChild(document.createTextNode(utils.formatNumber(repo.stars)));
      footer.appendChild(starMetric);

      var forkMetric = createElement('span', 'repo-metric');
      forkMetric.setAttribute('aria-label', repo.forks + ' forks');
      forkMetric.appendChild(createSvgIcon([
        'M6 3v12',
        'M18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
        'M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
        'M18 9a9 9 0 0 1-9 9'
      ]));
      forkMetric.appendChild(document.createTextNode(utils.formatNumber(repo.forks)));
      footer.appendChild(forkMetric);

      card.appendChild(header);
      card.appendChild(desc);
      card.appendChild(footer);
      dom.reposGrid.appendChild(card);
    });

    dom.reposSection.hidden = false;
  }

  async function handleSearch(rawUsername) {
    var validation = utils.validateUsername(rawUsername);
    if (!validation.valid) {
      clearSearchResults();
      dom.searchLoading.hidden = true;
      dom.searchEmptyState.hidden = false;
      showBanner(
        dom.searchError,
        dom.searchErrorTitle,
        dom.searchErrorMessage,
        'Invalid Username',
        validation.error,
        'error-banner'
      );
      dom.usernameInput.focus();
      return;
    }

    if (searchController) {
      searchController.abort();
    }
    searchController = new AbortController();
    var currentRequestId = ++searchRequestId;
    var signal = searchController.signal;

    clearSearchResults();
    dom.searchEmptyState.hidden = true;
    dom.searchLoadingText.textContent = 'Searching profile for "' + validation.username + '"...';
    dom.searchLoading.hidden = false;
    dom.searchSubmitBtn.disabled = true;

    try {
      var profile = await api.fetchUserProfile(validation.username, { signal: signal });
      if (currentRequestId !== searchRequestId) {
        return;
      }

      dom.searchLoading.hidden = true;
      renderProfile(profile);

      // Phase 2: fetch repositories using profile.reposUrl
      dom.reposSection.hidden = false;
      dom.reposEmpty.hidden = true;
      dom.reposError.hidden = true;
      dom.reposLoading.hidden = false;

      try {
        var repos = await api.fetchUserRepositories(profile.reposUrl, { signal: signal });
        if (currentRequestId !== searchRequestId) {
          return;
        }
        renderRepositories(repos, profile.publicRepos);
      } catch (repoErr) {
        if (repoErr && repoErr.name === 'AbortError') {
          return;
        }
        if (currentRequestId !== searchRequestId) {
          return;
        }
        dom.reposLoading.hidden = true;
        dom.reposCount.textContent = '';
        showBanner(
          dom.reposError,
          dom.reposErrorTitle,
          dom.reposErrorMessage,
          getErrorTitle(repoErr),
          repoErr.message || 'Could not load repositories for this user.',
          repoErr.code === 'RATE_LIMIT' ? 'warning-banner' : 'error-banner'
        );
      }
    } catch (err) {
      if (err && err.name === 'AbortError') {
        return;
      }
      if (currentRequestId !== searchRequestId) {
        return;
      }
      dom.searchLoading.hidden = true;
      var isNotFound = err && err.code === 'NOT_FOUND';
      var isRateLimit = err && err.code === 'RATE_LIMIT';
      var displayMessage = isNotFound
        ? 'No GitHub account matched "' + validation.username + '". Check the spelling and try again.'
        : (err && err.message) || 'An unexpected error occurred while fetching this profile.';
      showBanner(
        dom.searchError,
        dom.searchErrorTitle,
        dom.searchErrorMessage,
        getErrorTitle(err),
        displayMessage,
        isRateLimit ? 'warning-banner' : 'error-banner'
      );
    } finally {
      if (currentRequestId === searchRequestId) {
        dom.searchSubmitBtn.disabled = false;
      }
    }
  }

  function clearBattleResults() {
    dom.battleError.hidden = true;
    dom.battleSummary.hidden = true;
    dom.battleSummary.textContent = '';
    dom.battleResults.hidden = true;
    dom.battleResults.textContent = '';
  }

  function resetBattleView() {
    if (battleController) {
      battleController.abort();
      battleController = null;
    }
    battleRequestId += 1;
    dom.battleUser1.value = '';
    dom.battleUser2.value = '';
    dom.battleLoading.hidden = true;
    dom.battleSubmitBtn.disabled = false;
    clearBattleResults();
    dom.battleUser1.focus();
  }

  function getOutcomeDisplay(outcome) {
    switch (outcome) {
      case 'winner':
        return { cardClass: 'battle-card--winner', badgeClass: 'badge--winner', label: 'Winner' };
      case 'loser':
        return { cardClass: 'battle-card--loser', badgeClass: 'badge--loser', label: 'Loser' };
      case 'tie':
        return { cardClass: 'battle-card--tie', badgeClass: 'badge--tie', label: 'Tie' };
      case 'available':
        return { cardClass: 'battle-card--available', badgeClass: 'badge--available', label: 'Loaded' };
      default:
        return { cardClass: 'battle-card--error', badgeClass: 'badge--error', label: 'Failed' };
    }
  }

  function createBattleCard(participant, maxStars, slotLabel) {
    var display = getOutcomeDisplay(participant.outcome);
    var card = createElement('article', 'battle-card ' + display.cardClass);

    var topRow = createElement('div', 'battle-card-top');
    topRow.appendChild(createElement('span', 'battle-badge ' + display.badgeClass, display.label));
    topRow.appendChild(createElement('span', 'battle-rank-label', slotLabel));
    card.appendChild(topRow);

    if (!participant.ok) {
      var errBody = createElement('div', 'battle-error-body');
      var failedName = participant.username || slotLabel;
      errBody.appendChild(createElement('p', 'battle-error-user', '@' + failedName));
      errBody.appendChild(
        createElement(
          'p',
          'battle-error-msg',
          (participant.error && participant.error.message) || 'Could not retrieve this GitHub user.'
        )
      );
      card.appendChild(errBody);
      return card;
    }

    var profile = participant.profile;

    var profileRow = createElement('div', 'battle-profile');
    profileRow.appendChild(
      createAvatarImage(profile.avatarUrl, profile.login + ' GitHub avatar', 'battle-avatar')
    );

    var identity = createElement('div', 'battle-identity');
    identity.appendChild(createElement('h3', 'battle-name', profile.name));
    var link = createElement('a', 'profile-username', '@' + profile.login);
    link.href = profile.htmlUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    identity.appendChild(link);
    profileRow.appendChild(identity);
    card.appendChild(profileRow);

    var starsBox = createElement('div', 'battle-stars-box');
    var starsHeader = createElement('div', 'battle-stars-header');
    starsHeader.appendChild(createElement('span', 'stat-label', 'Total Stars'));
    starsHeader.appendChild(
      createElement('span', 'section-meta', participant.repoCount + ' repos analyzed')
    );
    starsBox.appendChild(starsHeader);
    starsBox.appendChild(createElement('div', 'battle-stars-value', utils.formatNumber(participant.totalStars)));

    var barTrack = createElement('div', 'battle-bar-track');
    barTrack.setAttribute('aria-hidden', 'true');
    var barFill = createElement('div', 'battle-bar-fill');
    var percent = maxStars > 0 ? Math.round((participant.totalStars / maxStars) * 100) : 0;
    barFill.style.width = percent + '%';
    barTrack.appendChild(barFill);
    starsBox.appendChild(barTrack);
    card.appendChild(starsBox);

    var metrics = createElement('div', 'battle-metrics');
    [
      { label: 'Public Repos', value: utils.formatNumber(profile.publicRepos) },
      { label: 'Total Forks', value: utils.formatNumber(participant.totalForks) },
      { label: 'Followers', value: utils.formatNumber(profile.followers) }
    ].forEach(function (item) {
      var box = createElement('div', 'battle-metric-box');
      box.appendChild(createElement('div', 'stat-label', item.label));
      box.appendChild(createElement('div', 'stat-value', item.value));
      metrics.appendChild(box);
    });
    card.appendChild(metrics);

    return card;
  }

  function renderBattleComparison(result) {
    dom.battleSummary.textContent = '';
    dom.battleSummary.classList.remove('error-banner', 'warning-banner', 'winner-banner', 'tie-banner');

    if (result.status === 'error') {
      dom.battleSummary.classList.add('error-banner');
    } else if (result.status === 'partial') {
      dom.battleSummary.classList.add('warning-banner');
    } else if (result.winner) {
      dom.battleSummary.classList.add('winner-banner');
    } else {
      dom.battleSummary.classList.add('tie-banner');
    }

    var summaryTitle = createElement('p', 'banner-title', result.summary);
    dom.battleSummary.appendChild(summaryTitle);

    if (result.status === 'complete' && (result.left.profile.publicRepos > result.left.repoCount || result.right.profile.publicRepos > result.right.repoCount)) {
      dom.battleSummary.appendChild(
        createElement(
          'p',
          'banner-message',
          'Note: Star totals are summed from the up to 100 most recently pushed repositories per user.'
        )
      );
    }

    dom.battleSummary.hidden = false;

    dom.battleResults.textContent = '';
    var maxStars = Math.max(
      result.left.ok ? result.left.totalStars : 0,
      result.right.ok ? result.right.totalStars : 0
    );

    dom.battleResults.appendChild(createBattleCard(result.left, maxStars, 'Challenger 1'));
    dom.battleResults.appendChild(createBattleCard(result.right, maxStars, 'Challenger 2'));
    dom.battleResults.hidden = false;
  }

  async function handleBattle(rawUser1, rawUser2) {
    var val1 = utils.validateUsername(rawUser1);
    var val2 = utils.validateUsername(rawUser2);

    if (!val1.valid || !val2.valid) {
      clearBattleResults();
      var message;
      var targetInput;
      if (!val1.valid && !val2.valid) {
        message = 'Please enter two valid GitHub usernames to start Battle Mode.';
        targetInput = dom.battleUser1;
      } else if (!val1.valid) {
        message = 'Challenger 1: ' + val1.error;
        targetInput = dom.battleUser1;
      } else {
        message = 'Challenger 2: ' + val2.error;
        targetInput = dom.battleUser2;
      }
      showBanner(
        dom.battleError,
        dom.battleErrorTitle,
        dom.battleErrorMessage,
        'Check Challenger Usernames',
        message,
        'error-banner'
      );
      targetInput.focus();
      return;
    }

    if (battleController) {
      battleController.abort();
    }
    battleController = new AbortController();
    var currentRequestId = ++battleRequestId;
    var signal = battleController.signal;

    clearBattleResults();
    dom.battleLoading.hidden = false;
    dom.battleSubmitBtn.disabled = true;

    try {
      var comparison = await api.fetchBattleComparison(rawUser1, rawUser2, { signal: signal });
      if (currentRequestId !== battleRequestId) {
        return;
      }
      dom.battleLoading.hidden = true;
      renderBattleComparison(comparison);
    } catch (err) {
      if (err && err.name === 'AbortError') {
        return;
      }
      if (currentRequestId !== battleRequestId) {
        return;
      }
      dom.battleLoading.hidden = true;
      showBanner(
        dom.battleError,
        dom.battleErrorTitle,
        dom.battleErrorMessage,
        getErrorTitle(err),
        (err && err.message) || 'Could not complete the Battle Mode comparison.',
        'error-banner'
      );
    } finally {
      if (currentRequestId === battleRequestId) {
        dom.battleSubmitBtn.disabled = false;
      }
    }
  }

  // Event wiring
  dom.modeSearchBtn.addEventListener('click', function () {
    setMode('search');
  });

  dom.modeBattleBtn.addEventListener('click', function () {
    setMode('battle');
  });

  dom.searchForm.addEventListener('submit', function (event) {
    event.preventDefault();
    handleSearch(dom.usernameInput.value);
  });

  dom.searchClearBtn.addEventListener('click', resetSearchView);

  dom.battleForm.addEventListener('submit', function (event) {
    event.preventDefault();
    handleBattle(dom.battleUser1.value, dom.battleUser2.value);
  });

  dom.battleResetBtn.addEventListener('click', resetBattleView);

  document.querySelectorAll('[data-quick-user]').forEach(function (button) {
    button.addEventListener('click', function () {
      var user = button.getAttribute('data-quick-user') || '';
      dom.usernameInput.value = user;
      handleSearch(user);
    });
  });
})();
