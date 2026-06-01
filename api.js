/**
 * api.js — Centralized API client for CelestiOS
 * All backend communication flows through this module.
 *
 * Backend: https://celestios-backend-application.onrender.com
 * Auth: Google OAuth2 (token stored in localStorage)
 */

const CelestiAPI = (() => {
    // Dynamic URL: localhost for local dev, production URL for deployed
    const BASE_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
        ? 'http://localhost:8001'
        : 'https://celestios-backend-application.onrender.com';

    // ─── Token & User Management ─────────────────────────────────────
    function getToken() {
        return localStorage.getItem('celesti_authToken') || null;
    }

    function setToken(token) {
        localStorage.setItem('celesti_authToken', token);
    }

    function clearToken() {
        localStorage.removeItem('celesti_authToken');
    }

    function getUserId() {
        return localStorage.getItem('celesti_userId');
    }

    function setUserId(id) {
        localStorage.setItem('celesti_userId', id);
    }

    function isAuthenticated() {
        // Backend uses user_id for all API calls, no Bearer token needed
        return !!getUserId();
    }

    // ─── Core Fetch Wrapper ──────────────────────────────────────────
    async function request(endpoint, options = {}) {
        const url = endpoint.startsWith('http') ? endpoint : `${BASE_URL}${endpoint}`;
        const token = getToken();

        const headers = {
            'Content-Type': 'application/json',
            ...(options.headers || {}),
        };

        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        try {
            const response = await fetch(url, {
                ...options,
                headers,
            });

            if (response.status === 401 || response.status === 403) {
                console.warn('[CelestiAPI] Auth token expired or invalid.');
                return { ok: false, status: response.status, error: 'Unauthorized' };
            }

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                console.error(`[CelestiAPI] ${response.status} on ${endpoint}`, errorData);
                return { ok: false, status: response.status, error: errorData };
            }

            const data = await response.json();
            return { ok: true, data };
        } catch (err) {
            console.error(`[CelestiAPI] Network error on ${endpoint}:`, err);
            return { ok: false, status: 0, error: 'Network error' };
        }
    }

    // ─── Health Check ────────────────────────────────────────────────
    async function healthCheck() {
        return request('/health');
    }

    // ─── Authentication ──────────────────────────────────────────────

    /**
     * Initiates Google OAuth login.
     * Fetches the auth_url from /auth/login and redirects to Google.
     */
    async function loginViaGoogle() {
        try {
            // Determine intent based on context
            const currentPage = window.location.pathname.split('/').pop().replace('.html', '');
            const isAuthPage = currentPage === 'signup' || currentPage === 'signin' || currentPage === 'onboarding';

            // Check localStorage for explicit intent (set by signin/signup pages)
            const intent = localStorage.getItem('celesti_authIntent') || (isAuthPage ? 'signin' : 'connect_calendar');
            console.log('[CelestiAPI] OAuth intent:', intent);

            // Pass intent to backend
            const response = await fetch(`${BASE_URL}/auth/login?intent=${intent}`);
            const data = await response.json();
            if (data && data.auth_url) {
                // Only store returnUrl if we're connecting calendar from within the app
                if (!isAuthPage) {
                    // User is connecting calendar from daily_checkin, insights, etc.
                    localStorage.setItem('celesti_returnUrl', window.location.href);
                    console.log('[CelestiAPI] Storing returnUrl for calendar connection:', window.location.href);
                } else {
                    // User is doing initial signup/signin - do NOT store returnUrl
                    localStorage.removeItem('celesti_returnUrl');
                    console.log('[CelestiAPI] Initial auth flow - not storing returnUrl');
                }

                // Clear authIntent after using it
                localStorage.removeItem('celesti_authIntent');

                window.location.href = data.auth_url;
                return;
            }
            console.error('[CelestiAPI] No auth_url returned from /auth/login');
        } catch (e) {
            console.error('[CelestiAPI] Failed to fetch auth URL:', e);
        }
    }

    /**
     * Handles the OAuth callback.
     * Checks URL params for token/user_id that the backend sets after redirect.
     * Returns true if auth data was found.
     */
    function handleAuthCallback() {
        const params = new URLSearchParams(window.location.search);
        const hash = new URLSearchParams(window.location.hash.substring(1));

        // Check for auth=success (the real backend format)
        const authSuccess = params.get('auth') === 'success';

        // Get user_id from params
        const userId = params.get('user_id') || hash.get('user_id');

        // Also check for token if backend sends one
        const token = params.get('token') || params.get('access_token') || hash.get('token') || hash.get('access_token');

        // Get optional profile fields
        const email = params.get('email') || hash.get('email');
        const name = params.get('name') || hash.get('name');

        if (token) {
            setToken(token);
            console.log('[CelestiAPI] Token stored from callback.');
        }
        if (userId) {
            setUserId(userId);
            console.log('[CelestiAPI] User ID stored:', userId);
        }
        if (email) {
            localStorage.setItem('celesti_userEmail', email);
        }
        if (name) {
            localStorage.setItem('celesti_userName', name);
        }

        // Auth is valid if we got either auth=success with user_id, or a token
        const hasAuth = (authSuccess && !!userId) || !!token || !!userId;

        if (hasAuth) {
            console.log('[CelestiAPI] Auth callback successful. User:', userId);
        }

        return { token, userId, email, name, hasAuth };
    }

    /**
     * Fetches the current user's profile from /auth/me.
     * NOTE: Backend may not have this endpoint implemented yet.
     * For now, we rely on OAuth callback data stored in localStorage.
     */
    async function getCurrentUser() {
        const userId = getUserId();

        // Try /auth/me with user_id parameter (backend requires it)
        let url = `/auth/me?user_id=${encodeURIComponent(userId)}`;
        console.log('[CelestiAPI] Fetching profile from:', url);
        let result = await request(url);

        // If backend returns 404, user was deleted - clear everything and redirect to signin
        if (!result.ok && result.status === 404) {
            console.warn('[CelestiAPI] User not found in database (404). User was deleted. Logging out.');

            // Clear ALL localStorage (user was deleted from backend)
            localStorage.clear();
            sessionStorage.clear();

            // Redirect to signin
            window.location.href = '/signin';

            // Return error to prevent further processing
            return {
                ok: false,
                error: 'User not found',
                status: 404
            };
        }

        // If backend doesn't support endpoint (405, 500), use cached data
        if (!result.ok && (result.status === 405 || result.status === 500)) {
            console.warn('[CelestiAPI] Backend profile endpoint not available. Using cached OAuth data.');

            // Return cached data from localStorage (populated during OAuth)
            const cachedData = {
                user_id: userId,
                id: userId,
                email: localStorage.getItem('celesti_userEmail'),
                name: localStorage.getItem('celesti_userName'),
                profession: localStorage.getItem('celesti_profession'),
                short_term_goal: localStorage.getItem('celesti_goal'),
                timezone: localStorage.getItem('celesti_timezone'),
            };

            return {
                ok: true,
                data: cachedData,
                fromCache: true
            };
        }

        if (result.ok && result.data) {
            // Store user details locally if present
            if (result.data.id) setUserId(result.data.id);
            if (result.data.user_id) setUserId(result.data.user_id);
            if (result.data.name) localStorage.setItem('celesti_userName', result.data.name);
            if (result.data.email) localStorage.setItem('celesti_userEmail', result.data.email);
            if (result.data.timezone) localStorage.setItem('celesti_timezone', result.data.timezone);

            // Persist onboarding status if returned by backend
            if (result.data.profession) localStorage.setItem('celesti_profession', result.data.profession);
            if (result.data.short_term_goal) localStorage.setItem('celesti_goal', result.data.short_term_goal);
            if (result.data.profession || result.data.short_term_goal) {
                localStorage.setItem('celesti_setupCompleted', 'true');
            }

            // Persist calendar connection status from backend
            if (result.data.calendar_connected === true) {
                localStorage.setItem('calendar_connected', 'true');
                localStorage.setItem('celesti_calendarConnected', 'true');
            }

            console.log('[CelestiAPI] Profile loaded from backend:', {
                email: result.data.email,
                name: result.data.name,
                userId: result.data.id || result.data.user_id,
                calendarConnected: result.data.calendar_connected
            });
        }

        return result;
    }

    /**
     * Updates the user's profile.
     * @param {object} profile — { name, age, profession, short_term_goal, timezone, insight_time }
     */
    async function updateProfile(profile) {
        const userId = getUserId();
        if (!userId) {
            console.warn('[CelestiAPI] updateProfile: No user ID.');
            return { ok: false, error: 'No user ID' };
        }

        const url = `/auth/profile/${encodeURIComponent(userId)}`;
        console.log('[CelestiAPI] Updating profile for', userId, profile);
        return request(url, {
            method: 'POST',
            body: JSON.stringify(profile),
        });
    }

    // ─── Calendar ────────────────────────────────────────────────────

    /**
     * Syncs the user's Google Calendar events to the backend.
     */
    async function syncCalendar(date) {
        const userId = getUserId();
        if (!userId) {
            console.warn('[CelestiAPI] syncCalendar: No user ID.');
            return { ok: false, error: 'No user ID' };
        }

        const browserTz = getBrowserTimezone();
        let url = `/calendar/sync?user_id=${encodeURIComponent(userId)}`;
        if (date) url += `&date=${encodeURIComponent(date)}`;
        url += `&tz=${encodeURIComponent(browserTz)}`;

        console.log('[CelestiAPI] Syncing calendar for', userId, date, browserTz);
        return request(url, { method: 'POST' });
    }

    /**
     * Fetches calendar events for a given day.
     */
    async function getCalendarEvents(date) {
        const userId = getUserId();
        if (!userId) {
            console.warn('[CelestiAPI] getCalendarEvents: No user ID.');
            return { ok: false, error: 'No user ID' };
        }

        const browserTz = getBrowserTimezone();
        const url = `/calendar/events?user_id=${encodeURIComponent(userId)}&date=${encodeURIComponent(date)}&tz=${encodeURIComponent(browserTz)}`;
        console.log('[CelestiAPI] Fetching events for', userId, date, browserTz);
        return request(url);
    }

    /**
     * Disconnects Google Calendar by revoking OAuth tokens.
     */
    async function disconnectCalendar() {
        const userId = getUserId();
        if (!userId) {
            console.warn('[CelestiAPI] disconnectCalendar: No user ID.');
            return { ok: false, error: 'No user ID' };
        }

        const url = `/calendar/disconnect?user_id=${encodeURIComponent(userId)}`;
        console.log('[CelestiAPI] Disconnecting calendar for', userId);
        return request(url, { method: 'POST' });
    }

    // ─── Recommendations / Insights ──────────────────────────────────

    /**
     * Fetches AI-generated recommendations for a given day.
     * Backend-first: Gets check-in data from database, not localStorage.
     */
    async function getRecommendations(date) {
        const userId = getUserId();
        if (!userId) {
            console.warn('[CelestiAPI] getRecommendations: No user ID.');
            return { ok: false, error: 'No user ID' };
        }

        let url = `/recommendations?user_id=${encodeURIComponent(userId)}&date=${encodeURIComponent(date)}&tz=${encodeURIComponent(getTimezone())}`;

        // Backend-first: Get check-in data from database
        let sleep = null;
        let energy = null;
        let priority = null;
        let viewForAPI = 'morning';

        try {
            const checkinResult = await getCheckin(date);
            if (checkinResult.ok && checkinResult.data && checkinResult.data.exists) {
                sleep = checkinResult.data.sleep_hours;
                energy = checkinResult.data.energy_level;
                priority = checkinResult.data.priority;
                console.log('[CelestiAPI] Using backend check-in data:', { sleep, energy, priority });
            }
        } catch (e) {
            console.warn('[CelestiAPI] Failed to fetch check-in data, will request without params:', e);
        }

        // Determine view based on current time (backend will use this for formatting)
        const hour = new Date().getHours();
        if (hour >= 12 && hour < 17) viewForAPI = 'afternoon';
        else if (hour >= 17) viewForAPI = 'evening';

        url += `&view=${encodeURIComponent(viewForAPI)}`;
        if (sleep) url += `&sleep_hours=${encodeURIComponent(sleep)}`;
        if (energy) url += `&energy_level=${encodeURIComponent(energy.toLowerCase())}`;
        if (priority) url += `&priority=${encodeURIComponent(priority)}`;

        console.log('[CelestiAPI] Fetching recommendations from backend endpoint...');
        return await request(url);
    }

    // ─── Feedback ────────────────────────────────────────────────────

    /**
     * Submits daily feedback (rating + comments).
     * @param {object} feedback — { rating: 1-5, comments?: string }
     */
    async function submitFeedback(feedback) {
        const userId = getUserId();
        if (!userId) {
            console.warn('[CelestiAPI] submitFeedback: No user ID.');
            return { ok: false, error: 'No user ID' };
        }

        const payload = {
            user_id: userId,
            date: todayStr(),
            rating: feedback.rating,
            thoughts: feedback.thoughts || feedback.comments || null,
            feedback_type: feedback.type || 'general',
            created_at: new Date().toISOString(),
        };

        console.log('[CelestiAPI] Submitting feedback:', payload);
        return request('/feedback', {
            method: 'POST',
            body: JSON.stringify(payload),
        });
    }

    // ─── Visualizations ──────────────────────────────────────────────

    async function getDailyVisualization(date) {
        const userId = getUserId();
        if (!userId) return { ok: false, error: 'No user ID' };

        const url = `/visualization/daily?user_id=${encodeURIComponent(userId)}&date=${encodeURIComponent(date)}&tz=${encodeURIComponent(getTimezone())}`;
        return request(url);
    }

    // ─── Utility ─────────────────────────────────────────────────────

    /**
     * Returns the browser's current timezone (where user is physically located).
     * Used for calendar sync to show events in user's current location.
     */
    function getBrowserTimezone() {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    }

    /**
     * Returns the user's preference timezone for insights/scheduling.
     * Falls back to browser timezone if not set.
     */
    function getTimezone() {
        return localStorage.getItem('celesti_timezone')
            || getBrowserTimezone();
    }

    function todayStr() {
        const date = new Date().toLocaleDateString('en-CA');
        console.log('[CelestiAPI.todayStr] Returning date:', date, 'TEST_HOUR:', window.TEST_HOUR);
        return date;
    }

    function yesterdayStr() {
        const d = new Date();
        d.setDate(d.getDate() - 1);
        return d.toLocaleDateString('en-CA');
    }

    // ─── Check-ins ───────────────────────────────────────────────────

    /**
     * Save daily check-in data to backend.
     * @param {object} checkin — { date, sleep_hours, energy_level, priority }
     */
    async function saveCheckin(checkin) {
        const userId = getUserId();
        if (!userId) {
            console.warn('[CelestiAPI] saveCheckin: No user ID.');
            return { ok: false, error: 'No user ID' };
        }

        const payload = {
            user_id: userId,
            date: checkin.date || todayStr(),
            sleep_hours: checkin.sleep_hours,
            energy_level: checkin.energy_level,
            priority: checkin.priority,
        };

        console.log('[CelestiAPI] Saving check-in:', payload);
        return await request(`/checkin`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
    }

    /**
     * Get check-in data for a specific date.
     * @param {string} date — YYYY-MM-DD format
     */
    async function getCheckin(date) {
        const userId = getUserId();
        if (!userId) {
            console.warn('[CelestiAPI] getCheckin: No user ID.');
            return { ok: false, error: 'No user ID' };
        }

        const url = `/auth/checkins/${encodeURIComponent(userId)}?date=${encodeURIComponent(date)}`;
        console.log('[CelestiAPI] Getting check-in for date:', date);
        return await request(url);
    }

    /**
     * Save evening check-in data to backend.
     * @param {object} eveningCheckin — { date, completed_priority, disruption, disruption_detail }
     */
    async function saveEveningCheckin(eveningCheckin) {
        const userId = getUserId();
        if (!userId) {
            console.warn('[CelestiAPI] saveEveningCheckin: No user ID.');
            return { ok: false, error: 'No user ID' };
        }

        const payload = {
            date: eveningCheckin.date || todayStr(),
            completed_priority: eveningCheckin.completed_priority,
            disruption: eveningCheckin.disruption,
            disruption_detail: eveningCheckin.disruption_detail || null,
        };

        console.log('[CelestiAPI] Saving evening check-in:', payload);
        return await request(`/auth/checkins/evening?user_id=${encodeURIComponent(userId)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
    }

    /**
     * Check if evening check-in is completed for a specific date.
     * @param {string} date — YYYY-MM-DD format
     */
    async function getEveningCheckinStatus(date) {
        const userId = getUserId();
        if (!userId) {
            console.warn('[CelestiAPI] getEveningCheckinStatus: No user ID.');
            return { ok: false, error: 'No user ID' };
        }

        const url = `/auth/checkins/evening/${encodeURIComponent(userId)}?date=${encodeURIComponent(date)}`;
        console.log('[CelestiAPI] Getting evening check-in status for date:', date);
        return await request(url);
    }

    /**
     * Get AI-generated rest-of-day plan for late arrivals (4+ PM).
     * @param {object} lateStartData — { date, late_start, started_at }
     */
    async function getRestOfDayPlan(lateStartData) {
        const userId = getUserId();
        if (!userId) {
            console.warn('[CelestiAPI] getRestOfDayPlan: No user ID.');
            return { ok: false, error: 'No user ID' };
        }

        const tz = getBrowserTimezone();
        const payload = {
            date: lateStartData.date || todayStr(),
            late_start: true,
            started_at: lateStartData.started_at,
        };

        // Include focus if provided (night work mode)
        if (lateStartData.focus) {
            payload.focus = lateStartData.focus;
        }

        console.log('[CelestiAPI] Getting rest-of-day plan:', payload);
        return await request(`/recommendations/rest-of-day?user_id=${encodeURIComponent(userId)}&tz=${encodeURIComponent(tz)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
    }

    /**
     * Apply burnout changes via MS Graph API
     * @param {object} data — { focus_block, priority }
     */
    async function applyBurnoutChanges(data) {
        const userId = getUserId();
        if (!userId) {
            console.warn('[CelestiAPI] applyBurnoutChanges: No user ID.');
            return { ok: false, error: 'No user ID' };
        }

        const payload = {
            user_id: userId,
            ...data
        };

        console.log('[CelestiAPI] Applying burnout changes:', payload);
        return await request(`/burnout/apply`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
    }

    function logout() {
        clearToken();
        localStorage.removeItem('celesti_userId');
        localStorage.removeItem('celesti_userName');
        localStorage.removeItem('celesti_userEmail');
        localStorage.removeItem('celesti_returnUrl');
        localStorage.removeItem('celesti_sleep');
        localStorage.removeItem('celesti_energy');
        localStorage.removeItem('celesti_priority');
        localStorage.removeItem('celesti_workHours');
        localStorage.removeItem('celesti_chatHistory');
        localStorage.removeItem('calendar_connected');
        localStorage.removeItem('celesti_calendarConnected');
        localStorage.removeItem('calendar_skipped');
        window.location.href = 'signin';
    }

    // ─── Password Authentication ─────────────────────────────────────

    /**
     * Manual signup with email and password.
     * @param {object} data — { email, password, name }
     */
    async function manualSignup(data) {
        console.log('[CelestiAPI] Manual signup:', data.email);
        return request('/auth/signup', {
            method: 'POST',
            body: JSON.stringify(data),
        });
    }

    /**
     * Manual signin with email and password.
     * @param {object} data — { email, password }
     */
    async function manualSignin(data) {
        console.log('[CelestiAPI] Manual signin:', data.email);
        return request('/auth/signin', {
            method: 'POST',
            body: JSON.stringify(data),
        });
    }

    /**
     * Request password reset email.
     * @param {string} email
     */
    async function forgotPassword(email) {
        console.log('[CelestiAPI] Forgot password:', email);
        return request('/auth/forgot-password', {
            method: 'POST',
            body: JSON.stringify({ email }),
        });
    }

    /**
     * Reset password with token.
     * @param {object} data — { token, new_password }
     */
    async function resetPassword(data) {
        console.log('[CelestiAPI] Reset password with token');
        return request('/auth/reset-password', {
            method: 'POST',
            body: JSON.stringify(data),
        });
    }

    /**
     * Validate email authentication token for one-click login from emails.
     * @param {string} token — Email auth token
     * @returns {Promise} — { ok, data: { user_id, email, name } }
     */
    async function validateEmailToken(token) {
        console.log('[CelestiAPI] Validating email auth token');
        return request('/auth/validate-email-token', {
            method: 'POST',
            body: JSON.stringify({ token }),
        });
    }

    // ─── Public API ──────────────────────────────────────────────────
    return {
        BASE_URL,
        loginViaGoogle,
        handleAuthCallback,
        getCurrentUser,
        updateProfile,
        isAuthenticated,
        getToken,
        getUserId,
        setToken,
        setUserId,
        logout,
        healthCheck,
        syncCalendar,
        getCalendarEvents,
        disconnectCalendar,
        getRecommendations,
        submitFeedback,
        getDailyVisualization,
        getTimezone,
        getBrowserTimezone,
        todayStr,
        yesterdayStr,
        manualSignup,
        manualSignin,
        forgotPassword,
        resetPassword,
        validateEmailToken,
        saveCheckin,
        getCheckin,
        saveEveningCheckin,
        getEveningCheckinStatus,
        getRestOfDayPlan,
        applyBurnoutChanges,
    };
})();
