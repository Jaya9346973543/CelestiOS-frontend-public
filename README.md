# CelestiOS Frontend

**The user-facing interface for CelestiOS — an AI-powered burnout detection and adaptive scheduling platform.**

A lightweight, framework-free frontend built with vanilla HTML, CSS, and JavaScript. Deployed on Netlify.

---

## Architecture

```
                    +-------------------+
                    |    Netlify CDN    |
                    |  celesti.life     |
                    +--------+----------+
                             |
                    +--------+----------+
                    |   Static Files    |
                    |  HTML + CSS + JS  |
                    +--------+----------+
                             |
                    +--------+----------+
                    |     api.js        |
                    | Centralized API   |
                    | Client Wrapper    |
                    +--------+----------+
                             |
                             | REST API (HTTPS)
                             v
                    +-------------------+
                    | CelestiOS Backend |
                    |     (FastAPI)     |
                    +-------------------+
```

### Page Flow

```
index.html (Landing)
    |
    +---> signup.html -----> onboarding.html ----+
    |                                            |
    +---> signin.html ---------------------------+
                                                 |
                                                 v
                                    daily_checkin.html
                                    (Main App Experience)
                                         |
                         +---------------+----------------+
                         |               |                |
                    insights.html  integrations.html  settings.html
                    (AI Insights)  (Oura, Fitbit,    (Profile &
                                   Google, MS 365)    Preferences)
                         |
                    dashboard/
                    (Burnout Visualization)
```

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| **Markup** | Vanilla HTML5 |
| **Styling** | CSS3 with CSS Variables (dark/light theme) |
| **Logic** | Vanilla JavaScript (ES6+) |
| **API Client** | Custom `CelestiAPI` wrapper (`api.js`) |
| **Hosting** | Netlify (CDN + auto-deploy) |
| **Dev Server** | Python `http.server` (`server.py`) |

---

## Pages

| Page | File | Description |
|------|------|-------------|
| **Landing** | `index.html` | Product overview, feature highlights, CTA |
| **Sign Up** | `signup.html` | Google OAuth + email/password registration |
| **Sign In** | `signin.html` | Google OAuth + email/password login |
| **Daily Check-in** | `daily_checkin.html` | Morning & evening check-in chat interface, calendar view, burnout detection, meeting movement suggestions |
| **Insights** | `insights.html` | AI-generated daily insights, rest-of-day planning |
| **Integrations** | `integrations.html` | Connect/disconnect Oura Ring, Fitbit, Google Calendar, Microsoft 365 |
| **Settings** | `settings.html` | Profile, timezone, notification preferences, email scheduling |
| **Dashboard** | `dashboard/index.html` | Burnout score visualization and optimized schedule view |
| **Feedback** | `feedback.html` | Daily reflection and feedback submission |
| **Onboarding** | `onboarding.html` | First-time user setup wizard |
| **Password Reset** | `forgot_password.html`, `reset-password.html` | Password recovery flow |
| **Unsubscribe** | `unsubscribe.html` | Email notification opt-out |
| **Legal** | `privacy.html`, `terms.html` | Privacy policy and terms of service |
| **Vision** | `vision.html` | Product vision and roadmap |

---

## Key Features

### Adaptive Chat Interface
The daily check-in (`daily_checkin.html`) uses a conversational UI that adapts based on time of day:
- **Morning (6-11 AM)** — Sleep, energy, and priority check-in with calendar overview
- **Afternoon (12-4 PM)** — Late-start flow with rest-of-day optimization
- **Evening (5-8 PM)** — Priority completion review and disruption analysis
- **Night (9 PM+)** — Night work detection and gentle reminders

### Burnout Detection UI
Visualizes the backend's drain score with actionable meeting movement suggestions. Users can approve/reject AI-recommended schedule changes with one click.

### Health Integration Dashboard
Connect wearables (Oura Ring, Fitbit) via OAuth and see how sleep, readiness, and HRV data influence daily recommendations.

### Dark/Light Theme
System-preference-aware theming with manual toggle. Persisted via `localStorage`.

---

## API Client (`api.js`)

All backend communication goes through the `CelestiAPI` singleton:

```javascript
// Authentication
CelestiAPI.login()              // Google OAuth redirect
CelestiAPI.manualSignup(data)   // Email/password signup
CelestiAPI.manualSignin(data)   // Email/password signin

// Check-ins
CelestiAPI.submitCheckin(data)  // Morning check-in
CelestiAPI.submitEvening(data)  // Evening check-in

// Insights
CelestiAPI.getInsights(userId)  // AI daily insights
CelestiAPI.getRestOfDay(data)   // Rest-of-day plan

// Burnout
CelestiAPI.detectBurnout(data)  // Burnout analysis
CelestiAPI.applyChanges(data)   // Apply meeting moves

// Health
CelestiAPI.getHealthStatus(id)  // Wearable connection status
CelestiAPI.syncHealth(data)     // Manual health data sync
```

---

## Project Structure

```
celestiOS-frontend/
├── index.html               # Landing page
├── signin.html              # Login
├── signup.html              # Registration
├── daily_checkin.html       # Main app (check-in + calendar + burnout)
├── insights.html            # AI insights display
├── integrations.html        # Wearable & calendar connections
├── settings.html            # User preferences
├── feedback.html            # Daily feedback
├── onboarding.html          # First-time setup
├── forgot_password.html     # Password reset request
├── reset-password.html      # Password reset form
├── unsubscribe.html         # Email opt-out
├── privacy.html             # Privacy policy
├── terms.html               # Terms of service
├── vision.html              # Product vision
│
├── api.js                   # Centralized API client
├── dark-theme.css           # Dark theme styles
├── theme-init.js            # Theme detection & toggle
├── favicon.svg              # App icon
│
├── dashboard/
│   └── index.html           # Burnout visualization
│
├── server.py                # Local dev server (Python)
├── netlify.toml             # Netlify deployment config
├── .htaccess                # Apache redirects
├── robots.txt               # Search engine directives
├── sitemap.xml              # SEO sitemap
└── .well-known/
    └── security.txt         # Security contact
```

---

## Quick Start

```bash
# Clone
git clone https://github.com/<your-username>/celestiOS-frontend-public.git
cd celestiOS-frontend-public

# Run local dev server
python server.py
# Opens at http://localhost:8000

# Or use any static file server
npx serve .
```

**Backend required:** This frontend connects to the [CelestiOS Backend](https://github.com/<your-username>/celestiOS-backend-public). The API base URL is configured in `api.js`.

---

## Deployment

Deployed on **Netlify** with automatic builds from the main branch.

- **Production:** [celesti.life](https://celesti.life)
- **Config:** `netlify.toml` handles routing and redirects

---

## License

MIT
