# GOVINNOVATE AI — Complete Application Report

## 1. Executive Summary

GOVINNOVATE is a React + TypeScript frontend connected to a FastAPI backend. It is designed to support a government innovation lifecycle:

1. View challenges and dashboard statistics.
2. Create a government challenge from a problem statement.
3. Analyze the challenge with OpenAI when configured, or with deterministic demo logic otherwise.
4. Store suggested KPIs and challenge information in the database.
5. Complete readiness and approval checks.
6. Publish the challenge.
7. Find startups using calculated multi-factor matching.
8. Inspect a selected startup.
9. Select a startup and send a pilot invitation.
10. Let the startup accept, decline, or request clarification.
11. Confirm the pilot after acceptance and start it explicitly.
12. Monitor pilot KPIs, milestones, dates, and issues.
13. Evaluate a completed pilot.
14. Record a scale-up, retest, or stop decision.

The application is functional in several important areas, but it is not a complete production procurement platform. It is a single-page demo-style application with screen state held in React, a SQLite default database, optional OpenAI integration, synthetic/demo pilot measurements, and several presentation-only controls.

The report is based on the implementation in the current repository. It does not treat a label, card, or button as functional unless the code demonstrates the corresponding behavior.

### Key accuracy findings

- There are no browser URL routes. The frontend switches between logical screen IDs in `frontend/src/App.tsx`.
- The backend has real challenge, startup, matching, readiness, pilot, KPI, issue, evaluation, and decision APIs.
- Startup matches are calculated on request and persisted to the `StartupMatch` table for the selected challenge.
- Challenge analysis can use OpenAI, but the default path is deterministic demo analysis when no usable key is configured.
- The displayed “AI” startup score is primarily rule-based weighted scoring, not an embedding model or learned ranking model.
- Pilot data upload is real CSV parsing and database storage. The repository includes synthetic demo startup data, but pilot measurements are created through CSV upload rather than automatically seeded at pilot creation.
- Evaluation is rule-based and stores a text labeled as a demo AI summary. It does not call OpenAI during pilot evaluation.
- The frontend has a number of static presentation elements, including export behavior, some pilot copy, a static pending-items panel, and a static evaluation-criteria statement. Invitation records and notifications are dynamic and backend-backed.
- The current frontend build is available through the scripts in `frontend/package.json`; backend execution is through Uvicorn.

## 2. Application Purpose

The application exists to help a government innovation officer move from an operational problem to a controlled technology pilot and a measurable decision.

The intended value is:

- Structure an unclear government problem into a challenge.
- Suggest measurable KPIs.
- Check whether a challenge is ready for publication.
- Compare startups against the challenge using documented data and calculated scores.
- Avoid immediately committing to a large procurement by testing a startup in a bounded pilot.
- Monitor measurable outcomes before deciding whether to scale, retest, or stop.

This purpose is reflected in the frontend copy, the challenge-to-pilot object relationships, and the backend workflow. However, the current implementation should be described as a functioning prototype/demo rather than a fully integrated production workflow.

## 3. Complete Screen List

The application declares these logical screens in `frontend/src/App.tsx`:

| Logical screen ID | Component | How reached |
|---|---|---|
| `dashboard` | `Dashboard` | Initial screen and sidebar |
| `challenges` | `Challenges` | Sidebar, dashboard |
| `create-challenge` | `CreateChallenge` | Dashboard, challenges, startup discovery empty state |
| `ai-processing` | `AIProcessing` | After challenge creation |
| `challenge-output` | `ChallengeOutput` | Challenge list, dashboard, AI processing |
| `readiness-check` | `ReadinessCheck` | Challenge output |
| `startup-discovery` | `StartupDiscovery` | Sidebar, dashboard, challenges, after publish |
| `startup-detail` | `StartupDetail` | Startup discovery graph |
| `pilot-plan` | `PilotPlan` | Startup detail |
| `pilot-invitations` | `PilotInvitations` | Pilot sidebar, notification panel, pending invitation login |
| `pilot-dashboard` | `PilotDashboard` | Sidebar, confirmed-pilot launch |
| `evaluation-scale` | `EvaluationScale` | Sidebar, pilot dashboard when evaluation is available |

These are not URL routes. There is no React Router configuration and no route path such as `/dashboard` or `/challenges/1`. Navigation is an in-memory `screen` state. Refreshing the browser starts the app at `dashboard`; selected challenge, startup, and pilot IDs are restored from browser local storage when available, and the app falls back to the first available API record.

There are no separate frontend screens named “Challenge Analysis”, “KPI Editor”, “Pilot Creation form”, “KPI Monitoring”, “Issue Management”, or “Export Report”. Their relevant UI is embedded in the screens listed above. Pilot invitations have a dedicated `pilot-invitations` screen.

## 4. Screen-by-Screen Explanation

### 4.1 Dashboard

**Screen name:** Innovation Command Center  
**Logical route:** `dashboard`  
**Purpose:** Provide a high-level view of challenges, startups, pilots, and successful evaluations.  
**Primary user:** Government innovation manager or officer.  
**Why it exists:** It gives the officer a starting point and links to the main lifecycle actions.

#### What the user sees

- Page heading “Innovation Command Center”.
- Four statistic cards:
  - Active Challenges.
  - Startups in Database.
  - Active Pilots.
  - Successful Pilots.
- A featured challenge area.
- A short list of additional challenges.
- Quick Actions.
- Recent Activity.
- Sidebar navigation and a static user identity block.

#### Data and API behavior

On mount, `Dashboard.tsx` requests:

- `GET /api/dashboard` for the four counts.
- `GET /api/challenges` for the challenge list.

The backend calculates dashboard counts as follows:

- Active challenges: challenge status in `READY`, `PUBLISHED`, or `PILOT_ACTIVE`.
- Startups in database: count of `Startup` rows.
- Active pilots: pilots whose status is `ACTIVE`.
- Successful pilots: evaluations with an explicit final decision of `SCALE_UP`.

The featured challenge is the first active challenge returned by the frontend filter, or the first challenge if none is active. The challenge list is ordered by creation time descending by the backend.

#### UI elements and actions

- **New Challenge:** switches to `create-challenge`. It does not call an API until the form is submitted.
- **View All Challenges:** switches to `challenges`.
- **Explore Challenge:** stores the featured challenge ID in `App.tsx`, then opens `startup-discovery`.
- **View Details:** stores the featured challenge ID, then opens `challenge-output`.
- **Quick Action: Create New Challenge:** opens `create-challenge`.
- **Quick Action: Discover Startups:** opens `startup-discovery`. It does not itself choose a challenge; the app-level selected challenge is used if available.
- **Quick Action: View Pilot Dashboard:** opens `pilot-dashboard` using the app-level selected pilot ID. It does not choose a pilot from a list.
- **Quick Action: Evaluation & Scale:** opens `evaluation-scale` using the app-level selected pilot ID. It does not choose a pilot from a list.
- **Recent Activity:** displays challenge rows and statuses returned by `GET /api/challenges`; the rows are not clickable.

#### Static or partial elements

- The “AI Match Score” area on the featured challenge does not show a score. It only says to see matched startups.
- There is no dashboard control to choose a challenge or pilot before using the quick actions.
- The user block says “Jane Doe / Innovation Manager” and is presentation-only.

**Next screens:** `create-challenge`, `challenges`, `startup-discovery`, `challenge-output`, `pilot-dashboard`, or `evaluation-scale`, depending on the action.

### 4.2 Challenges

**Screen name:** Challenges  
**Logical route:** `challenges`  
**Purpose:** Browse, search, filter, inspect, and discover startups for stored challenges.  
**Primary user:** Government innovation officer.

#### What the user sees

- Challenge heading and description.
- Status filter buttons: All, Draft, Ready, Published, Pilot Active, Evaluation, Completed.
- Search input.
- Challenge cards with title, status, department, location, budget, and pilot duration.
- View Details and, for eligible statuses, Discover Startups.
- Loading placeholders and a retry state.

#### Data source

The screen calls `GET /api/challenges`. The backend returns challenge ID, title, department, location, status, budget, and pilot duration.

Search and status filtering are frontend-only operations over the returned list. Search checks title, department, and location. The filter values are compared exactly with the backend status strings.

#### Actions

- **Create New Challenge:** opens `create-challenge`.
- **View Details:** stores the challenge ID and opens `challenge-output`.
- **Discover Startups:** stores the challenge ID and opens `startup-discovery`.
- **Status buttons:** change only local filtering state.
- **Search:** changes only local filtering state.
- **Retry:** calls `GET /api/challenges` again after a load failure.

#### Important limitation

The UI includes filters for `READY`, `PUBLISHED`, `PILOT_ACTIVE`, `EVALUATION`, and `COMPLETED`, but the backend explicitly changes a challenge to `PUBLISHED` during publication and does not expose a challenge status update API for all these lifecycle values. Some filter options may therefore produce no results unless records have been created or changed outside the shown frontend workflow.

**Next screens:** `create-challenge`, `challenge-output`, or `startup-discovery`.

### 4.3 Create Challenge

**Screen name:** Create Challenge  
**Logical route:** `create-challenge`  
**Purpose:** Collect a government problem and create a challenge with AI-generated supporting content and KPIs.  
**Primary user:** Government officer defining a problem.

#### Form fields

- Problem Title.
- Problem Description.
- Department.
- Location.
- Expected Outcome.
- Budget in INR.
- Pilot Duration, represented by select values of 90, 180, 270, or 365 days.
- Additional Tags.

The selected tags are stored only in React state. They are not included in the request payload and are not stored in the database.

#### Creation behavior

Both visible submit buttons currently call the same `submitChallenge()` function:

1. Build a `ChallengeInput` object from the fields.
2. Call `POST /api/challenges/analyze`.
3. Read the returned objectives and suggested KPIs.
4. Call `POST /api/challenges` with the original form fields, generated objective text, generated KPI objects, and `ai_generated: true`.
5. Store the new challenge ID in `App.tsx`.
6. Navigate to `ai-processing`.

#### Buttons

- **Generate Challenge with AI:** performs the two-request creation flow above.
- **Save Draft:** also performs the same two-request AI analysis and create flow. It is not a separate draft-saving implementation.
- **Additional Tags:** toggle local visual selection only.

#### Database effect

The backend creates one `Challenge` row with status defaulting to `DRAFT`, then creates one `KPI` row per submitted KPI. The challenge is not published by this screen.

#### Static or partial elements

- The creation stepper is a visual presentation element. It always highlights “Problem Definition”; it does not update across screens.
- The AI Tip is static copy.
- There is no frontend validation for required fields before calling the API. Pydantic validates positive budget and duration, but empty strings are not generally rejected by the shown schema.
- Selected tags do not affect AI analysis or matching.

**Next screen:** `ai-processing` after a successful create request.

### 4.4 AI Processing

**Screen name:** AI Processing Live  
**Logical route:** `ai-processing`  
**Purpose:** Show the newly created challenge’s stored information, match count, KPI count, and readiness state before reviewing the generated output.  
**Primary user:** Government officer who has just created a challenge.

#### API calls

On mount, the screen requests:

- `GET /api/challenges/{challenge_id}`.
- `GET /api/challenges/{challenge_id}/matches`.
- `GET /api/challenges/{challenge_id}/readiness`.

The screen does not initiate a separate asynchronous AI job. The AI analysis happened before database creation in the create screen.

#### Displayed elements

- Challenge title.
- Processing task list.
- Progress bar calculated from the visible task booleans.
- Startups Scanned.
- Parameters Analyzed.
- KPIs Generated.
- Readiness completion summary.
- View Challenge Output button.

The seven task statuses are derived from whether stored text exists, whether required fields are truthy, whether match count is greater than zero, whether KPIs exist, and whether readiness has a total greater than zero. They are not backend job statuses.

#### Action

- **View Challenge Output:** opens `challenge-output` once the challenge request has returned successfully.

#### Static or partial elements

- The “AI Processing Live” title and brain illustration are visual presentation.
- The “Running...” branch references `t.active`, but the task objects do not define `active`, so no task is actually marked active by the current implementation.
- The screen calls the match endpoint with its default minimum score, so “Startups Scanned” means returned matches, not all database records scanned.
- The progress percentage is a UI calculation, not a backend processing percentage.

**Next screen:** `challenge-output`.

### 4.5 Challenge Output

**Screen name:** Challenge Generated  
**Logical route:** `challenge-output`  
**Purpose:** Let the officer review the stored challenge definition, KPI suggestions, budget, duration, and startup matching summary before readiness checks.  
**Primary user:** Government officer reviewing a generated challenge.

#### API calls

- `GET /api/challenges/{challenge_id}`.
- `GET /api/challenges/{challenge_id}/matches`.

#### Displayed data

- Challenge title, department, and location.
- Problem statement.
- Objective.
- Expected outcome.
- KPI names, targets, directions, and units.
- Pilot duration.
- Pilot location.
- Budget.
- Match status and count.
- Top recommended startup name and rounded score when available.

The displayed budget, duration, KPI data, and challenge text come from the `Challenge` and related `KPI` records. The match summary comes from calculated match response data.

#### Actions

- **Regenerate:** navigates back to `ai-processing`; it does not call the analysis endpoint or regenerate anything.
- **Proceed to Readiness Check:** opens `readiness-check`.

#### Important limitation

The word “Regenerate” is currently a navigation action only. No challenge fields or KPI records are changed by it.

**Next screen:** `ai-processing` or `readiness-check`.

### 4.6 Readiness Check

**Screen name:** Challenge Readiness Check  
**Logical route:** `readiness-check`  
**Purpose:** Confirm that a challenge has content, KPIs, operational scope, and required approval records before publication.  
**Primary user:** Government officer and the internal approvers represented by the demo.

#### API calls

On load:

- `GET /api/challenges/{challenge_id}/readiness`.
- `GET /api/challenges/{challenge_id}`.

When completing a KPI check:

- `POST /api/challenges/{challenge_id}/kpis/{kpi_id}/approve` for every unapproved KPI.

When completing an approval check:

- `POST /api/challenges/{challenge_id}/approvals` with an approval type, `APPROVED`, and `Demo Officer`.

When publishing:

- `POST /api/challenges/{challenge_id}/publish`.

#### Checklist

The backend always evaluates nine checks:

- Problem statement.
- KPIs defined and approved.
- Evaluation criteria, represented by a non-empty expected outcome.
- Budget approval.
- Pilot location and scope.
- Legal approval.
- IPR/data approval.
- Stakeholder approval.
- Review board approval.

The backend returns completed count, total count, individual items, and `can_publish`.

#### Actions

- **Complete:** approves all unapproved KPIs for the KPI item, or creates/updates one approval record for the selected approval type.
- **Back:** opens `challenge-output`.
- **Publish Challenge:** enabled only when the backend says every check is complete. On success, the backend sets challenge status to `PUBLISHED`, then the screen navigates to `startup-discovery`.

#### Score

The frontend calculates:

`score = round(completed_checks / total_checks * 100)`

This score is not stored in the database. The “Good to Publish” wording is always displayed, even when the challenge is not ready and the button is disabled.

#### Important limitation

The approval comment and actor values used by this screen are demo-oriented, even though the API itself requires an authenticated government role. There is no approval delegation, comments UI, or real legal/procurement integration in this screen.

**Next screen:** `challenge-output` or `startup-discovery`.

### 4.7 Startup Discovery

**Screen name:** Startup Discovery Network  
**Logical route:** `startup-discovery`  
**Purpose:** Retrieve startups that match the selected challenge and allow filtering and selection.  
**Primary user:** Government officer looking for potential pilot partners.

#### API calls

The screen requests:

- `GET /api/challenges/{challenge_id}/matches` with optional `minimum_score`, `funding_stage`, `technology`, `industry`, and `pilot_ready` query parameters.
- `GET /api/challenges/{challenge_id}` for challenge title and location.

#### Displayed elements

- Challenge title and location.
- A network map with a central challenge node.
- Startup nodes positioned in an SVG diagram.
- Score, startup name, and city on each node.
- A match legend.
- Number of displayed and total matching startups.
- A filter panel containing minimum score, funding stage, technology, industry, and pilot readiness.
- No-match details including problem domains, database coverage, and required capabilities.

The graph shows at most eight startups. The total count shown beside the graph is the number of returned recommended and partial matches.

#### Filtering

Filters cause a new match API request. The backend filters startup rows before calculating scores for the remaining records. Minimum score is constrained by the API to 0 through 100. The frontend initializes it to 0, so this screen can show partial and lower-scoring results even though the backend default threshold is 60 when the query is omitted.

#### Actions

- **Create a Challenge:** opens `create-challenge` when no challenge is selected.
- **Lower Match Threshold:** lowers the local threshold by 10, but only appears when the current result list is empty.
- **Reset filters:** resets local filter state and triggers a new request.
- **Startup node click or keyboard Enter/Space:** stores the startup’s public `startup_id` and opens `startup-detail`.

#### Static or partial elements

- The network layout is a visual representation of returned data; the coordinates are calculated in the browser and do not represent geographic or relationship data.
- The legend uses fixed text labels that do not exactly match the helper thresholds: the helper treats 80 or more as green, while the legend says “Score 85+” for green and “Score 80-84” for purple.
- Government officers can send persisted pilot invitations to matched startups. Invitation status and the optional government message are stored in the backend; startup users can accept, decline, or request clarification.

**Next screen:** `startup-detail`.

### 4.8 Startup Detail & Evaluation

**Screen name:** Startup Detail & Evaluation  
**Logical route:** `startup-detail`  
**Purpose:** Show a selected startup’s profile and its calculated match against the selected challenge.  
**Primary user:** Government officer comparing a possible pilot partner.

#### API calls

- `GET /api/startups/{startup_id}`.
- `GET /api/challenges/{challenge_id}/matches?minimum_score=0`.

The second request is used to find the selected startup’s match result. The score displayed in the overall score circle comes from this calculated match response.

#### Displayed data

Database-backed startup fields include:

- Startup name.
- Description.
- Industry.
- Technologies.
- Funding stage.
- City.
- Team size.
- Pilot readiness.
- Government experience count.
- Security readiness.
- Estimated pilot cost.
- Data source.
- Previous deployments.

The profile also calculates a government experience display score using `min(100, 35 + government_experience * 13)`. This is a frontend display calculation and is not the same as the backend match component formula, which uses a base of 30 and 14 points per deployment.

The match result supplies:

- Overall match score.
- Match level.
- Detailed score breakdown, although the current page does not render the breakdown.
- Strengths, gaps, and explanation, although the current page does not render them.

#### Actions

- **View Other Startups:** opens `startup-discovery`.
- **Invite to Pilot:** records the selection and sends a persisted invitation without creating or starting a pilot.
- **Invitation status:** the detail screen shows the current backend status, including `INVITED`, `ACCEPTED`, `DECLINED`, and `CLARIFICATION_REQUESTED`.

#### Static or partial elements

- The startup initials shown in the avatar are hardcoded as `GR`, not derived from the startup name.
- Security and other scorecard values are profile data, not interactive evaluations.
- This page is labeled “Evaluation”, but it does not create a formal pilot evaluation; it presents startup profile and match information.
- If the startup is not in the returned match set, the page shows no match score but still allows the pilot-plan navigation button.

**Next screen:** `startup-discovery` or `pilot-plan`.

### 4.9 Pilot Plan

**Screen name:** Pilot Plan  
**Logical route:** `pilot-plan`  
**Purpose:** Review the selected startup and challenge context before sending or reviewing a pilot invitation.  
**Primary user:** Government officer preparing a controlled pilot.

#### API calls

- `GET /api/startups/{startup_id}`.
- `GET /api/challenges/{challenge_id}`.
- On invitation: `POST /api/challenges/{challenge_id}/startup-invitations?startup_id={startup_id}`.
- Pilot creation is gated by an accepted invitation. The existing `POST /api/pilots` endpoint reuses the confirmed pilot record and does not activate it.

#### Displayed data

- Startup partner.
- Pilot location from the challenge.
- Duration from the challenge.
- Technology stack from the startup record.
- Pilot budget from the challenge.
- KPI targets and baselines from challenge KPI records.
- Summary values for budget, duration, location, department, KPI count, and technologies.

#### Invitation and launch behavior

The government officer does not launch a pilot from this screen. The invitation request stores the selected challenge, startup, government user, startup user, optional message, and `INVITED` status. The startup must accept before a confirmed pilot can exist. Acceptance creates or links a pilot with status `CONFIRMED`; the pilot becomes `ACTIVE` only after the startup uses **Start Confirmed Pilot**. Operational checkpoints and milestones are initialized at launch.

The former launch action is intentionally no longer the government-side path. The compatibility `POST /api/pilots` endpoint can reuse an accepted invitation’s confirmed pilot record, but it cannot create or activate a pilot without acceptance.

#### Actions

- **Back:** opens `startup-detail`.
- **Invite to Pilot:** sends the invitation and shows its current status.

#### Static or partial elements

- The status badge is a planning-state presentation element and is not a live invitation status.
- The pending items panel always says two items need completion and lists fixed text. It does not block launch and is not backed by an API.
- The evaluation criteria panel always says the pilot will be evaluated after 90 days against six KPIs and requires 75%; this is not derived from the selected challenge and may contradict actual duration, KPI count, or backend recommendation thresholds.
- There is no editable pilot plan form, procurement approval, contract, or budget release. Startup acceptance is implemented through the dedicated invitation screen.

**Next screen:** `startup-detail` or `pilot-invitations`; `pilot-dashboard` is used after the confirmed pilot is explicitly started.

### 4.10 Pilot Invitations

**Screen name:** Government Invitations / Pilot Opportunities  
**Logical route:** `pilot-invitations`  
**Purpose:** Let a pilot user review real government opportunities and respond before a pilot starts.  
**Primary user:** Authenticated pilot/startup user.

#### API calls

- `GET /api/pilot-invitations` to load invitations belonging to the authenticated pilot account.
- `POST /api/pilot-invitations/{id}/accept` to accept.
- `POST /api/pilot-invitations/{id}/decline` with an optional comment.
- `POST /api/pilot-invitations/{id}/clarification` with a required question/comment.
- `POST /api/pilots/{pilot_id}/start` after acceptance to launch a confirmed pilot.

#### Displayed data

- Challenge title and problem description.
- Government department and location.
- Pilot duration and budget from the challenge record.
- Government message exactly as stored on the invitation.
- Invitation date, response comment, government clarification response, and current status.
- Challenge KPI information through the invitation detail response.

#### Response lifecycle

`INVITED` can become `ACCEPTED`, `DECLINED`, or `CLARIFICATION_REQUESTED`. A clarification response is sent by the government through `POST /api/pilot-invitations/{id}/clarification-response`; the startup can then accept or decline. Accepted invitations create a `CONFIRMED` pilot, not an active pilot.

#### Notifications

The sidebar notification panel calls `GET /api/notifications`, displays the unread count, marks notifications read without deleting them, and opens the related invitation. A user-scoped WebSocket at `/api/notifications/ws?token=...` refreshes the list when a new notification is persisted. If the recipient is offline, the same notification remains available from the database at the next login.

**Next screen:** `pilot-dashboard` after the startup explicitly starts an accepted pilot.

### 4.11 Pilot Dashboard

**Screen name:** Pilot Dashboard  
**Logical route:** `pilot-dashboard`  
**Purpose:** Monitor a launched pilot’s dates, progress, milestones, KPI values, issues, and uploadable data.  
**Primary user:** Government pilot manager or officer.

#### API calls

On load and refresh:

- `GET /api/pilots/{pilot_id}`.
- `GET /api/pilots/{pilot_id}/kpis`.
- `GET /api/pilots/{pilot_id}/issues`.
- `GET /api/pilots/{pilot_id}/plan`.

For CSV upload:

- `POST /api/pilots/{pilot_id}/data` using multipart form data.

#### Displayed data

- Pilot status.
- Startup name, challenge title, and location from the pilot plan response.
- Start date, end date, current day, days remaining, and progress percentage.
- Milestone completion count and issue count.
- Up to four KPI cards with current value, target, achievement percentage, and status.
- Three SVG trend lines.
- Milestone-based activity log.
- CSV upload controls and success/error messages.

#### Progress and status source

The backend computes current dates dynamically from `date.today()` each time `GET /api/pilots/{pilot_id}` is called. See Section 12 for exact formulas.

#### KPI cards

`GET /api/pilots/{pilot_id}/kpis` uses the most recent stored measurement by date and ID, or the KPI baseline if no measurement exists. It calculates achievement using the KPI direction and returns either `on_track` or `needs_attention`.

#### Chart behavior

The chart data is derived from KPI names. Only KPI names containing “fuel”, “missed”, or “efficiency” populate the three series. The chart labels say “KPI Trend (6 Weeks)”, but the backend returns the actual stored values and the frontend does not construct six weekly points. If there is only one chart data point, the frontend duplicates it as “Current”; with no data, the chart has no points.

#### Upload behavior

The user selects a CSV file in the browser. The frontend checks the filename extension, then submits the file. On success, it reloads all pilot data. The backend validates dates and numeric KPI columns, stores recognized measurements, refreshes issue records, and returns counts.

#### Buttons

- **Export Report:** has no click handler and does nothing.
- **Evaluate Pilot:** opens `evaluation-scale` only when backend `evaluation_available` is true.
- **Select CSV:** opens the browser file picker.
- **Upload:** sends the selected CSV and refreshes the dashboard.

#### Static or partial elements

- There is no visible milestone edit control on this screen even though the backend exposes a milestone PATCH endpoint.
- Activity is now milestone-based, but it is not a timestamped operational audit log.
- The chart is only partially meaningful because it maps values based on KPI name text rather than using a general time-series structure.

**Next screen:** `evaluation-scale` when the pilot is complete or marked completed.

### 4.12 Evaluation & Scale Decision

**Screen name:** Evaluation & Scale Decision  
**Logical route:** `evaluation-scale`  
**Purpose:** Generate or retrieve a completed-pilot evaluation, show score components, and record the officer’s final decision.  
**Primary user:** Government decision-maker.

#### API calls

On load:

- `GET /api/pilots/{pilot_id}/kpis`.
- `GET /api/pilots/{pilot_id}/evaluation`.
- If the evaluation GET fails, `POST /api/pilots/{pilot_id}/evaluate`.
- `GET /api/pilots/{pilot_id}/plan`.
- `GET /api/pilots/{pilot_id}/issues`.

For decisions:

- `POST /api/pilots/{pilot_id}/decision` with `SCALE_UP`, `RETEST`, or `STOP`.

#### Displayed data

- KPI achievement checklist.
- Number of KPI targets met.
- KPI, milestone, data-quality, and operational score bars.
- Milestone statuses.
- Open issue count included in the operational message.
- Demo AI summary text.
- Overall score.
- Recommendation.
- Pilot, challenge, startup, location, budget, duration, and end date.
- Current recorded decision or Pending.

#### Evaluation behavior

The backend permits evaluation only if today is on or after the pilot end date, unless the pilot status is already `COMPLETED`. The evaluation endpoint then calculates the scores, stores an `Evaluation` row, changes pilot status to `COMPLETED`, and returns the evaluation.

The frontend fallback from GET to POST means visiting this screen can create an evaluation as a side effect if no evaluation exists and the pilot is eligible.

#### Decision buttons

- **Proceed to Scale:** records `SCALE_UP`.
- **Retest Pilot:** records `RETEST`.
- **Stop Pilot:** records `STOP`.

All three send the same generic comments string: `Recorded from evaluation report`. The backend stores the decision on the latest evaluation record. The decision does not trigger a separate deployment, new pilot, challenge closure, notification, or procurement process.

#### Important limitation

The backend recommendation is calculated from score thresholds, but the officer can record any of the three allowed decisions regardless of whether it agrees with the recommendation. The UI presents decision support; it does not enforce the recommendation.

## 5. Button & Action Map

| Button/action | Screen | Frontend behavior | API/backend behavior | Database effect | Next screen |
|---|---|---|---|---|---|
| New Challenge | Dashboard | `onNavigate("create-challenge")` | None until submit | None | Create Challenge |
| Create New Challenge | Challenges | Navigate | None until submit | None | Create Challenge |
| Generate Challenge with AI | Create Challenge | Analyze then create | POST analyze, then POST challenge | Creates Challenge and KPI rows | AI Processing |
| Save Draft | Create Challenge | Calls the same `submitChallenge()` as AI button | Same two POST requests | Creates a DRAFT challenge and KPI rows | AI Processing |
| Additional tag | Create Challenge | Toggles local array | None | None | Same screen |
| View All Challenges | Dashboard | Navigate | None | None | Challenges |
| Explore Challenge | Dashboard | Selects challenge ID and navigates | Later match request | None directly | Startup Discovery |
| View Details | Dashboard/Challenges | Selects challenge ID and navigates | Later challenge/match GET | None | Challenge Output |
| Retry | Challenges | Repeats challenge GET | GET challenges | None | Same screen |
| View Details | Challenge card | Selects challenge and opens output | Later GET challenge/matches | None | Challenge Output |
| Discover Startups | Challenge card | Selects challenge and opens discovery | Later GET matches/challenge | None | Startup Discovery |
| Regenerate | Challenge Output | Navigates to AI Processing | No API call | None | AI Processing |
| Proceed to Readiness Check | Challenge Output | Navigate | Readiness GET occurs on next screen | None | Readiness Check |
| Complete KPI check | Readiness | Approves every unapproved KPI | POST KPI approval per KPI | Sets KPI `approved=True` | Same screen after refresh |
| Complete approval check | Readiness | Sends approval type | POST approval | Creates or updates Approval row | Same screen after refresh |
| Back | Readiness | Navigate | None | None | Challenge Output |
| Publish Challenge | Readiness | Sends publish request, then navigates | Validates all nine checks and sets status `PUBLISHED` | Updates Challenge status | Startup Discovery |
| Lower Match Threshold | Startup Discovery | Decreases local score by 10 | New match GET | None | Same screen |
| Reset filters | Startup Discovery | Clears local filters | New match GET | None | Same screen |
| Startup graph node | Startup Discovery | Stores startup public ID | No immediate API call | None | Startup Detail |
| View Other Startups | Startup Detail | Navigate | New discovery GET | None | Startup Discovery |
| Invite to Pilot | Startup Detail | Sends optional message and displays invitation status | POST startup invitation | Persists selection, invitation, notification, and activity | Same screen |
| Back | Pilot Plan | Navigate | None | None | Startup Detail |
| View Invitation | Notification panel | Marks notification read and opens Invitations | PATCH notification read | Sets `is_read=True` | Pilot Invitations |
| Accept Pilot Invitation | Pilot Invitations | Sends response and refreshes detail | POST invitation accept | Sets `ACCEPTED`, creates/links `CONFIRMED` Pilot, notifies government | Same screen |
| Decline | Pilot Invitations | Sends optional reason and refreshes detail | POST invitation decline | Sets `DECLINED`, stores response, notifies government | Same screen |
| Request Clarification | Pilot Invitations | Sends required question and refreshes detail | POST invitation clarification | Sets `CLARIFICATION_REQUESTED`, stores response, notifies government | Same screen |
| Respond to Clarification | Startup Detail | Sends government response | POST clarification-response | Stores response and notifies startup | Same screen |
| Start Confirmed Pilot | Pilot Dashboard | Starts accepted pilot | POST pilot start | Changes `CONFIRMED` to `ACTIVE`, initializes operations | Same screen |
| Export Report | Pilot Dashboard | No handler | None | None | None |
| Evaluate Pilot | Pilot Dashboard | Navigate only if `evaluation_available` | Evaluation GET/POST happens on next screen | May create Evaluation and complete Pilot | Evaluation |
| Select CSV | Pilot Dashboard | Opens file picker | None | None | Same screen |
| Upload | Pilot Dashboard | Sends multipart file then refreshes | POST pilot data; Pandas parses/stores | Creates/replaces PilotKPIData and updates PilotIssue | Same screen |
| Proceed to Scale | Evaluation | Sends `SCALE_UP` decision | POST decision | Updates Evaluation decision fields | Same screen |
| Retest Pilot | Evaluation | Sends `RETEST` decision | POST decision | Updates Evaluation decision fields | Same screen |
| Stop Pilot | Evaluation | Sends `STOP` decision | POST decision | Updates Evaluation decision fields | Same screen |
| Sidebar Dashboard | Sidebar | Changes screen state | None immediately | None | Dashboard |
| Sidebar Challenges | Sidebar | Changes screen state | None immediately | None | Challenges |
| Sidebar Startups | Sidebar | Changes screen state | None immediately | None | Startup Discovery |
| Sidebar Pilots | Sidebar | Changes screen state | None immediately | None | Pilot Dashboard |
| Sidebar Reports | Sidebar | Changes screen state | None immediately | None | Evaluation |
| Sidebar Experts | Sidebar | Changes screen state | None immediately | None | Startup Detail |
| Sidebar Settings | Sidebar | No navigation because the handler excludes `settings` | None | None | None |

## 6. Complete User Workflow

### Actual primary workflow

```text
Government problem
      ↓
Dashboard
      ↓
Create Challenge
      ↓
POST /api/challenges/analyze
      ↓
POST /api/challenges
      ↓
AI Processing status view
      ↓
Challenge Output
      ↓
Readiness Check
      ↓
Approve KPIs and approval categories
      ↓
POST /api/challenges/{id}/publish
      ↓
Startup Discovery
      ↓
Calculated startup matching
      ↓
Startup Detail
      ↓
Select Startup
      ↓
Invite to Pilot
        ↓
POST /api/challenges/{id}/startup-invitations
      ↓
Persistent startup notification / WebSocket delivery
        ↓
Pilot Invitations
        ↓
ACCEPT / DECLINE / REQUEST CLARIFICATION
        ↓
ACCEPTED → CONFIRMED PILOT
        ↓
Start Confirmed Pilot
        ↓
POST /api/pilots/{id}/start
        ↓
ACTIVE Pilot Dashboard
      ↓
CSV upload measurements
      ↓
KPI and issue refresh
      ↓
Pilot completion by date or backend completion endpoint
      ↓
Evaluation
      ↓
SCALE_UP / RETEST / STOP decision
```

### Transition details

#### Dashboard to Create Challenge

- Trigger: New Challenge button.
- Data passed: none.
- API: none at click time.
- Purpose: collect a new problem.

#### Create Challenge to AI Processing

- Trigger: successful form submission.
- Data passed: new challenge ID via `App.tsx` state.
- APIs: analysis POST, then challenge POST.
- Database: Challenge and KPI records are created.
- Purpose of next screen: show the created record and derived status.

#### AI Processing to Challenge Output

- Trigger: View Challenge Output.
- Data passed: selected challenge ID in app state.
- APIs: challenge, match, readiness GETs.
- Database: read-only.
- Purpose: review the stored/generated challenge before publication.

#### Challenge Output to Readiness

- Trigger: Proceed button.
- Data passed: selected challenge ID.
- API: readiness GET on arrival.
- Purpose: require content, KPI, scope, and approval prerequisites.

#### Readiness to Startup Discovery

- Trigger: all checks complete and Publish Challenge clicked.
- API: publish POST.
- Database: challenge status changes to `PUBLISHED`.
- Purpose: only a ready/published challenge should be used for discovery, although the matching endpoint itself does not enforce published status.

#### Startup Discovery to Startup Detail

- Trigger: click or keyboard activation on a startup node.
- Data passed: public startup ID and the selected challenge ID.
- APIs: startup GET and match GET on detail screen.
- Database: read-only.
- Purpose: compare the startup profile with the challenge-specific calculated match.

#### Startup Detail to Pilot Invitation

- Trigger: Invite to Pilot.
- Data passed: selected startup ID and selected challenge ID.
- API: `POST /api/challenges/{id}/startup-invitations?startup_id={id}` with an optional government message.
- Database: records the startup selection, invitation, notification, and activity.
- Purpose: tell the selected startup that the government wants to work with it without starting a pilot.

#### Pilot Invitation to Confirmed Pilot

- Trigger: startup accepts the invitation.
- API: `POST /api/pilot-invitations/{id}/accept`.
- Database: changes the invitation to `ACCEPTED`, creates or links one `CONFIRMED` Pilot, and notifies the government user.
- Data passed: confirmed pilot ID is returned in the invitation response.
- Purpose: establish pilot agreement without activating operations.

#### Confirmed Pilot to Active Pilot Dashboard

- Trigger: startup clicks Start Confirmed Pilot.
- API: `POST /api/pilots/{id}/start`.
- Database: changes the pilot to `ACTIVE`, initializes checkpoints and milestones, updates the challenge status, and records activity.
- Purpose: begin operational pilot monitoring.

#### Pilot Dashboard to Evaluation

- Trigger: Evaluate Pilot when the backend reports evaluation available.
- Data passed: pilot ID.
- APIs: evaluation GET, or evaluate POST if no evaluation exists; KPI, plan, and issue GETs.
- Database: evaluation may be created and pilot status may become `COMPLETED`.
- Purpose: calculate a decision-support report only after completion eligibility.

#### Evaluation to Decision

- Trigger: Scale, Retest, or Stop button.
- API: decision POST.
- Database: latest Evaluation decision fields updated.
- Purpose: record the official choice represented by the UI.
- No further screen or external procurement workflow is implemented after the decision.

## 7. Government Officer Journey

### 1. I have a government problem. What do I do first?

Open the Dashboard and choose New Challenge, or use the Challenges screen’s Create New Challenge action.

### 2. How do I create a challenge?

Enter title, description, department, location, expected outcome, budget, and duration. Submit the form. The frontend first asks the backend analysis endpoint for generated objectives and KPIs, then creates the challenge record.

### 3. How does the system help formulate the problem?

`ai_service.py` analyzes the description. With a usable OpenAI key, it asks a configured OpenAI model for structured JSON. Without a key, it uses deterministic keyword-based demo analysis. The generated objective and KPI suggestions are sent into challenge creation.

### 4. How are KPIs created?

The analysis response contains KPI objects. The frontend sends them in the challenge creation request. The backend creates related KPI rows. In demo mode, three domain-specific KPIs plus System Uptime and Data Quality Score are generated.

### 5. Who or what determines KPI targets?

The current implementation determines targets through demo templates or the OpenAI response. The government officer does not edit the targets in the current frontend. The backend does not independently approve the target values; it only supports a later approval flag.

### 6. How does readiness get checked?

The backend computes nine checks from challenge content, KPI approval flags, and Approval rows. The frontend displays the results and lets the user mark the applicable checks complete.

### 7. Why are legal, IPR/data, and governance checks present?

They represent governance prerequisites before publication. In the code they are approval categories: LEGAL, IPR_DATA, STAKEHOLDER, and REVIEW_BOARD. They are not connected to external legal, procurement, identity, or board systems.

### 8. How does the challenge get published?

Every readiness check must be complete. The publish endpoint then changes the challenge status from its current value to `PUBLISHED`.

### 9. How does the system discover startups?

The selected challenge is sent to the match endpoint. The backend loads startup rows, applies optional filters, scores each remaining startup, sorts the results, and groups them into recommended and partial matches.

### 10. How is the AI match score calculated?

The match score is a weighted deterministic calculation. It uses semantic-like token and alias matching, string similarity, domain rules, capability rules, startup profile values, budget comparison, and documented readiness/experience fields. It is called AI in the product UI, but the current default matching implementation is rule-based and deterministic.

### 11. Why are multiple matching parameters used?

The scoring code tries to avoid choosing a startup based only on one keyword. It combines problem relevance, capabilities, technology, industry, experience, readiness, cost, technical maturity, and scalability.

### 12. How do I select a startup?

Click a startup node in Startup Discovery. The app stores its public startup ID and opens Startup Detail. Clicking Invite to Pilot records the selection and creates the invitation; selecting a startup does not start a pilot.

### 13. How do I invite a startup?

From Startup Detail, optionally enter a government message and click Invite to Pilot. The backend stores the invitation as `INVITED` and creates a persistent notification for the mapped pilot account.

### 14. What does the startup do next?

The startup opens the invitation from the notification panel or Invitations screen and reviews the challenge, budget, duration, KPIs, and government message. It can accept, decline with an optional reason, or request clarification with a required question.

### 15. When is the pilot created and started?

Acceptance creates or links a `CONFIRMED` pilot. The startup must then click Start Confirmed Pilot to transition it to `ACTIVE`. Government selection and invitation do not activate a pilot.

### 16. How is pilot progress calculated?

The backend calculates elapsed days from the system date and the pilot’s stored start/end dates. It returns current day, remaining days, and date-based progress. Milestone completion is tracked separately.

### 17. How does the system know whether the pilot is performing well?

It compares current KPI values with targets using the KPI direction. It labels each KPI `on_track` when achievement is at least 100; otherwise it labels it `needs_attention`. Open issues also affect the evaluation’s operational score.

### 18. How are KPI values updated?

The officer uploads a CSV. The backend recognizes columns whose names exactly match KPI names, parses numeric values, and stores measurements by pilot, KPI, and date. It uses the latest measurement as current value.

### 19. How are issues detected?

After KPI reads and uploads, `refresh_issues()` compares current values with targets. For increase KPIs, a current value below target is worse. For decrease KPIs, a current value above target is worse. A worse KPI gets an OPEN PilotIssue if one does not already exist. If it improves, an existing open issue is marked RESOLVED.

### 20. When can the pilot be evaluated?

When today is on or after the stored end date, or when the pilot status is `COMPLETED`. The backend rejects early evaluation with HTTP 409 unless status is already completed.

### 21. How is the final evaluation calculated?

The backend calculates KPI achievement, milestone achievement, data quality, operational performance, and a weighted overall score. It stores an Evaluation row and marks the Pilot `COMPLETED`.

### 22. What do Scale Up, Retest, and Stop mean?

They are allowed decision strings stored on the Evaluation row. The current system does not launch another workflow from them.

### 23. What happens after the decision?

The evaluation record is refreshed and the decision appears in the evaluation context. No external deployment, new pilot, closure, contract, procurement action, or decision-specific notification occurs.

## 8. Startup Journey

### How startups enter the system

The repository contains `backend/data/startups.csv` and an `import_startups.py` script. The script expects exactly 300 records and a fixed set of columns. It validates the record count and required columns, converts boolean fields, and inserts records into the `startups` table, skipping duplicate public startup IDs.

The frontend does not provide a startup registration form or startup self-service portal.

### Stored startup information

The `Startup` model stores:

- Internal numeric ID.
- Public startup ID.
- Name and description.
- Industry.
- Technologies.
- Problem domains.
- Funding stage.
- City and country.
- Team size.
- Pilot readiness.
- Government experience count.
- Previous deployments text.
- Security readiness.
- Pricing model.
- Scalability score.
- Technical capability score.
- Estimated pilot cost in lakh.
- DPIIT recognition.
- Data source.

### Discovery and filtering

Startup Discovery uses the challenge matching endpoint rather than directly calling `GET /api/startups`. The matching endpoint filters the startup database by funding stage, substring technology, substring industry, and boolean pilot readiness. Minimum score is applied after score calculation.

### Score generation

The score is calculated from challenge text and startup fields. The response includes a numeric score, match level, breakdown, strengths, gaps, and explanation.

### Selection and pilot participation

A startup selection is persisted in `StartupSelection` when the government officer invites it. The invitation stores the same challenge and startup foreign keys, the actual government user, and the mapped pilot user. The invitation status begins as `INVITED`.

The current demo datasets do not include a startup-user column. The application therefore maps startup records deterministically to one of the provisioned pilot accounts (`PILOT001` or `PILOT002`) and persists that mapping on the `Startup` row. No random users or duplicate startup records are created. In a production deployment, this field should be replaced by an explicit account-assignment workflow.

### Receiving and responding to invitations

The mapped pilot account receives a persistent `Notification` with type `PILOT_INVITATION`. If the user is online, the notification is also delivered through the authenticated user’s WebSocket connection. If offline, it remains available from `GET /api/notifications` after login.

The pilot user can open `PilotInvitations` and review the challenge, department, location, duration, budget, KPIs, government message, invitation date, and current response state. The available actions are:

- **Accept Pilot Invitation:** sets `ACCEPTED`, creates or links one `CONFIRMED` pilot, and notifies the government user.
- **Decline:** sets `DECLINED`, stores the optional reason, and notifies the government user.
- **Request Clarification:** sets `CLARIFICATION_REQUESTED`, stores the question, and notifies the government user.

After a government clarification response, the startup can accept or decline. A confirmed pilot becomes active only when the pilot user explicitly starts it.

### Data classification

**Database data:** startup profile fields imported from CSV.  
**Calculated data:** match score, score breakdown, match level, strengths, gaps, database coverage, and display scores.  
**AI-generated data:** only challenge analysis output when the OpenAI path is used. In the default demo path, challenge analysis is deterministic, not model-generated.  
**Presentation-only data:** startup initials `GR`, visual graph coordinates, some labels and copy.

## 9. What is a Pilot in GOVINNOVATE?

A pilot in this application is a bounded test of one startup’s solution for one government challenge, at one location, for a defined duration and budget.

The purpose is to collect evidence before a broader deployment. The application models this with:

- A challenge foreign key.
- A startup foreign key.
- Start and end dates.
- Location.
- Budget.
- Status.
- Date-based progress.
- Milestones.
- KPI measurements.
- Issues.
- A final evaluation.

For example, a government department may define a waste-route problem and select a startup with routing and fleet capabilities. The pilot could measure route efficiency, missed pickups, fuel, and uptime. In the actual code, the exact KPI names and values depend on the challenge and stored KPI rows. The waste example is an explanation, not a claim that every current database record uses those exact values.

During a pilot, the current implementation can:

- Show elapsed time and remaining time.
- Show milestone counts.
- Show KPI current values and targets.
- Accept CSV measurements.
- Create or resolve issues based on current KPI values.
- Produce an evaluation after the end date or explicit completion.

The current frontend does not expose milestone completion controls, although the backend has a milestone update endpoint. The pilot can also be seeded with synthetic demo KPI measurements at launch.

## 10. Where AI Is Used

### Challenge analysis

**Input:** challenge title, problem description, department, location, expected outcome, budget, and pilot duration.  
**Processing:**

- If `OPENAI_API_KEY` is missing or starts with `YOUR_`, use `demo_analysis()`.
- Otherwise instantiate `OpenAI` and request JSON using the selected model.
- If the OpenAI request fails or required fields are missing, print an error and use demo analysis.

**Output:** analysis label, problem profile, improved problem statement, objectives, expected outcomes, suggested KPIs, evaluation criteria, risks, required data, cybersecurity considerations, and IPR/data considerations.

**Why useful:** It reduces the effort required to structure an operational problem and creates a consistent starting point for KPIs and challenge review.

### Demo analysis

The default fallback is deterministic. It uses keyword groups to infer domains such as Waste Management, Smart Mobility, Water Management, Public Health, Energy Management, Public Safety, and Urban Planning. It identifies problem areas, capabilities, technologies, objectives, and KPI templates.

The fallback is not a generative model. It is rule-based text classification and templating.

### Startup matching

The startup matching implementation in `matching_service.py` is also primarily deterministic. It uses:

- Token extraction.
- Concept aliases.
- Direct token overlap.
- `difflib.SequenceMatcher` string similarity.
- Domain keyword rules.
- Capability keyword rules.
- Startup profile values.
- Weighted score components.

It does not call OpenAI. It does not use an embedding database or trained ranking model.

### Match components

The weighted components actually used in the total are:

| Component | Weight | Implementation summary |
|---|---:|---|
| Problem domain | 25% | Domain compatibility and semantic-like challenge/startup text comparison |
| Capability | 20% | Required capability coverage or semantic-like capability comparison |
| Technology | 20% | Challenge text and startup technology similarity plus key technology bonus |
| Industry | 10% | Domain/industry match or semantic-like similarity |
| Government experience | 5% | `min(100, 30 + government_experience * 14)` |
| Pilot readiness | 5% | 100 if true, 25 if false |
| Budget | 5% | Estimated pilot cost compared with challenge budget |
| Technical capability | 5% | Clamped startup technical capability score |
| Scalability | 5% | Clamped startup scalability score |

Security is calculated and returned in the breakdown response object as a reference score, but it is not in the `WEIGHTS` dictionary and therefore does not affect the total score.

The final score is:

`sum(component_score * component_weight for component in WEIGHTS)`, rounded to two decimals.

Match levels are:

- `Strong Match` for scores at least 80.
- `Partial Match` for scores at least 60 and below 80.
- `Not Suitable` below 60.

The endpoint groups scores at least 80 as recommended startups and scores below 80 as partial matches, provided they meet the requested minimum score.

### Evaluation summary

The evaluation endpoint stores a sentence beginning `Demo AI Analysis`, but the evaluation calculations themselves are rule-based. No OpenAI call is made while evaluating a pilot.

### Classification summary

- **AI/model integration:** optional OpenAI challenge analysis only.
- **Deterministic fallback:** challenge analysis without OpenAI.
- **Rule-based calculation:** startup matching, KPI achievement, progress, issue detection, and pilot evaluation.
- **Database lookup:** challenge, startup, KPI, pilot, issue, milestone, approval, and evaluation reads.
- **Calculated metrics:** counts, percentages, match scores, progress, achievement, and recommendations.

## 11. KPI System

A KPI is a measurable value used to judge whether a challenge or pilot is achieving its intended outcome.

### KPI fields

The `KPI` model stores:

- Name.
- Description.
- Direction: normally `increase` or `decrease`.
- Unit.
- Baseline.
- Target.
- Measurement method.
- Time period.
- Approved flag.
- Challenge foreign key.

### Creation

KPI rows are normally created from the analysis response during challenge creation. Pilot invitation acceptance and pilot start require the challenge to have configured KPI rows; the current invitation workflow does not invent fallback KPIs at launch.

### Baseline and target

The baseline and target are supplied by the analysis result or request payload. Demo-generated KPIs generally use `baseline: None` and a template target. The current frontend displays baseline and target but does not provide an edit form.

### Current value

The pilot KPI endpoint selects the latest stored `PilotKPIData.value` ordered by date and ID. If there is no measurement, it uses the KPI baseline.

### Achievement percentage

When current value and target exist:

- For `increase`: `min(100, max(0, round((current / target) * 100, 2)))`.
- For other directions, including the supported `decrease` path: `min(100, max(0, round((target / max(current, 0.0001)) * 100, 2)))`.

The frontend treats an achievement percentage of at least 100 as met/on track.

### Higher-is-better and lower-is-better

The backend supports both:

- Increase KPI: current should reach or exceed target.
- Decrease KPI: current should be at or below target.

The target semantics are not normalized as “percentage reduction” versus “final percentage”; the formula directly compares stored current and target values. Officers must therefore supply values consistent with the selected direction.

### Measurement source

Measurements can come from:

- Synthetic demo startup data may be used for matching; pilot measurements are supplied through CSV upload.
- CSV upload through the pilot dashboard.

There is no live sensor, government system, or startup API integration in the current code.

## 12. How Pilot Progress Is Calculated

The pilot record stores start date, end date, and some progress fields, but the GET pilot endpoint calculates the displayed time progress dynamically.

Let:

- `today = date.today()`.
- `total_days = max((end_date - start_date).days, 1)`.
- `elapsed = max(0, min(total_days, (today - start_date).days))`.

The endpoint returns:

- `current_day = elapsed`.
- `days_remaining = max(0, (end_date - today).days)`.
- `progress_percentage = round(elapsed / total_days * 100, 2)`.
- `evaluation_available = today >= end_date or pilot.status == "COMPLETED"`.

The frontend rounds the progress percentage for display.

### Milestone completion

A newly launched pilot receives four milestones:

- Deployment.
- Operational Testing.
- KPI Measurement.
- Validation.

The `milestones_completed` field is updated by the milestone PATCH endpoint when a milestone status changes. The completion count is also set to `total_milestones` by the demo completion endpoint.

The current frontend displays milestone counts but does not expose a completion button or editor.

### Pilot status

- Accepted invitations create pilots with status `CONFIRMED`.
- Confirmed pilots transition to `ACTIVE` only through the pilot-user start endpoint.
- The demo completion endpoint can set status to `COMPLETED`.
- Evaluation also sets status to `COMPLETED`.
- Decision recording does not change pilot status.

## 13. Issue Detection

Issue detection is implemented in `refresh_issues()` and is called by pilot creation, pilot GET, issue GET, and pilot data upload.

For every KPI belonging to the pilot’s challenge, the backend gets the latest pilot value. If current or target is missing, no issue decision is made.

A KPI is considered worse when:

- Direction is `increase` and `current < target`.
- Direction is `decrease` and `current > target`.
- For any other direction, the absolute difference is greater than 5% of the target magnitude.

If a KPI is worse and no OPEN issue exists for that pilot/KPI, the backend creates a `PilotIssue` with:

- Severity `MEDIUM`.
- Status `OPEN`.
- Details containing current and target values.

If the KPI is no longer worse and an OPEN issue exists, the backend changes it to `RESOLVED`.

The pilot’s `issues_flagged` field is recalculated as the count of OPEN issues.

### What does not happen

- The pilot does not stop automatically.
- Invitation and response events create persistent notifications. KPI issue detection itself does not send a notification.
- No escalation workflow is created.
- No frontend issue editing or acknowledgement control is shown.

## 14. Pilot Evaluation

### Availability

Evaluation is available when:

`today >= pilot.end_date OR pilot.status == "COMPLETED"`

Otherwise the backend returns HTTP 409.

### Inputs

Evaluation uses:

- KPI achievement percentages.
- Pilot milestone completion count and total milestone count.
- Whether every KPI has a current value.
- Current open issue count.
- Pilot and challenge records for context.

### Score formulas

Let `achievements` be all non-null KPI achievement percentages.

- KPI score: average of `achievements`, or 0 if none.
- Milestone score: `milestones_completed / max(total_milestones, 1) * 100`.
- Data quality score: 100 if every KPI has a current value, otherwise 50.
- Operational score: 100 if `issues_flagged == 0`, otherwise 70.
- Overall score:

`kpi_score * 0.5 + milestone_score * 0.15 + operational_score * 0.15 + data_quality_score * 0.2`

The overall score is rounded to two decimals.

### Recommendation

- Overall score at least 80: `SCALE_UP`.
- Overall score at least 50 and below 80: `RETEST`.
- Overall score below 50: `STOP`.

The text summary stored with the evaluation is fixed demo wording: it says decision support was generated from synthetic KPI measurements and pilot operations and that officials retain final authority.

### Decisions

The decision endpoint accepts only:

- `SCALE_UP`.
- `RETEST`.
- `STOP`.

It requires an existing evaluation and stores the selected decision, timestamp, and comments on that evaluation. The current UI sends the same generic comment for all decisions.

### Meaning in the current application

- **SCALE_UP:** record that the officer chose to proceed toward broader deployment. No deployment is created.
- **RETEST:** record that the officer chose to run another test. No new pilot is automatically created.
- **STOP:** record that the officer chose to stop. The decision endpoint does not trigger challenge closure or a vendor notification.

## 15. Database Architecture

The database is configured in `backend/app/database.py`.

- If `DATABASE_URL` is present and not a `YOUR_` placeholder, it is used.
- Otherwise the application uses `sqlite:///./govinnovate.db`.
- SQLite uses `check_same_thread=False`.
- SQLAlchemy creates tables through `Base.metadata.create_all(engine)`.
- The backend contains a small SQLite schema migration for selected columns.

### 15.1 Startup / `startups`

**Purpose:** Store imported startup profiles.  
**Important fields:** public startup ID, name, description, industry, technologies, domains, funding, location, readiness, experience, security, cost, technical score, scalability score, source.  
**Created by:** `import_startups.py` or other database setup code.  
**Updated by:** no frontend update endpoint is present.  
**Used by:** Startup Discovery, Startup Detail, matching, pilot creation, dashboard count.

### 15.2 Challenge / `challenges`

**Purpose:** Store a government problem/challenge and lifecycle status.  
**Important fields:** title, problem description, objectives, department, location, expected outcome, budget, duration, status, AI-generated flag, timestamps.  
**Relationships:** one Challenge has many KPI rows; approvals, pilots, and match references point to it.  
**Created by:** `POST /api/challenges`.  
**Updated by:** publish endpoint changes status; there is no general edit endpoint.  
**Used by:** Dashboard, Challenges, AI Processing, Challenge Output, Readiness, matching, Pilot Plan.

### 15.3 KPI / `kpis`

**Purpose:** Store measurable challenge targets and definitions.  
**Relationships:** belongs to a Challenge; referenced by pilot measurement and issue records.  
**Created by:** challenge creation.  
**Updated by:** KPI approval endpoint changes `approved`; no target-edit endpoint is present.  
**Used by:** Challenge Output, Readiness, Pilot Plan, Pilot Dashboard, Evaluation.

### 15.4 StartupMatch / `startup_matches`

**Purpose:** Model a possible persisted match record.  
**Fields:** challenge ID, startup ID, match component values, score, explanation, timestamp.  
**Current behavior:** the current `GET /api/challenges/{id}/matches` implementation calculates matches, returns them, and refreshes `StartupMatch` rows for the selected challenge.  
**Used by:** no current frontend screen reads this table directly.

### 15.5 Pilot / `pilots`

**Purpose:** Represent one startup working on one challenge.  
**Important fields:** challenge ID, startup ID, dates, location, budget, status, progress fields, milestone counts, issue count.  
**Created by:** accepted pilot invitation, or the compatibility `POST /api/pilots` path after acceptance.  
**Status lifecycle:** `CONFIRMED` after acceptance, `ACTIVE` only after the pilot user explicitly calls the start endpoint, then `COMPLETED` after completion/evaluation.  
**Updated by:** completion endpoint, milestone updates, issue refresh, evaluation status update.  
**Used by:** Pilot Plan, Pilot Dashboard, Evaluation.

### 15.6 PilotInvitation / `pilot_invitations`

**Purpose:** Represent the government’s invitation to one startup for one challenge.  
**Important fields:** challenge ID, startup ID, government user ID, startup user ID, optional pilot ID, status, message, creation time, response time, response comment, and government clarification response.  
**Created by:** government-only startup invitation endpoint.  
**Status values:** `INVITED`, `ACCEPTED`, `DECLINED`, and `CLARIFICATION_REQUESTED`.  
**Used by:** Startup Detail, Pilot Invitations, notification delivery, pilot confirmation, and government status tracking.

### 15.7 Notification / `notifications`

**Purpose:** Persist private user notifications.  
**Important fields:** recipient user ID, type, title, message, related invitation ID, read state, and timestamp.  
**Created by:** invitation creation and startup responses.  
**Updated by:** the recipient’s mark-read endpoint; notifications are not deleted.  
**Used by:** the sidebar notification panel and authenticated notification WebSocket.

### 15.8 Milestone / `milestones`

**Purpose:** Track named pilot delivery stages.  
**Relationships:** belongs to a Pilot.  
**Created by:** explicit start of a confirmed pilot creates four rows.  
**Updated by:** backend milestone PATCH endpoint or demo completion endpoint.  
**Used by:** pilot plan context, Pilot Dashboard activity, Evaluation delivery section.

### 15.9 PilotKPIData / `pilot_kpi_data`

**Purpose:** Store dated measurements for a pilot KPI.  
**Important fields:** pilot ID, KPI ID, date, value, source, validated flag, notes.  
**Created by:** CSV upload.  
**Updated by:** CSV upload replaces a same-day pilot/KPI measurement before inserting the new value.  
**Used by:** KPI endpoint, issue detection, evaluation.

### 15.10 PilotIssue / `pilot_issues`

**Purpose:** Store KPI-related operational issues.  
**Important fields:** pilot ID, KPI ID, severity, date, status, details.  
**Created/updated by:** `refresh_issues()`.  
**Used by:** Pilot Dashboard and Evaluation.

### 15.11 Approval / `approvals`

**Purpose:** Store readiness approval states.  
**Important fields:** challenge ID, approval type, status, approver, approved time, comments.  
**Created/updated by:** readiness screen through approval endpoint.  
**Used by:** readiness calculation and publication.

### 15.12 Evaluation / `evaluations`

**Purpose:** Store a completed pilot’s score, recommendation, summary, and officer decision.  
**Important fields:** pilot ID, overall score, component scores, recommendation, decision, decision timestamp, comments, summary, evaluated time.  
**Created by:** evaluate endpoint.  
**Updated by:** decision endpoint.  
**Used by:** Dashboard successful count and Evaluation screen.

### Relationship overview

```text
Challenge
  ├── KPI
  ├── Approval
  ├── Pilot ── Startup
  │     ├── Milestone
  │     ├── PilotKPIData ── KPI
  │     ├── PilotIssue ── KPI
  │     └── Evaluation
  └── calculated match results ── Startup
```

## 16. Backend API Map

### General

#### `GET /`

- Purpose: health message.
- Input: none.
- Output: `{"message": "GOVINNOVATE AI Backend Running"}`.
- Database: none.
- Frontend use: no current frontend screen call is shown for this endpoint.

All private `/api` endpoints require a bearer token. Role-restricted endpoints return `403` when a government or pilot user attempts the other role’s actions.

#### Authentication endpoints

- `POST /api/auth/login`: validates a provisioned demo credential and returns the authenticated user plus bearer token.
- `GET /api/auth/me`: returns the current authenticated user.
- `POST /api/auth/logout`: acknowledges session logout; the frontend also clears its local token.

### Dashboard

#### `GET /api/dashboard`

- Purpose: dashboard counters.
- Input: none.
- Output: active challenges, startup count, active pilots, successful pilots.
- Database: aggregate counts over Challenge, Startup, Pilot, Evaluation.
- Frontend: Dashboard.

### Startups

#### `GET /api/startups`

- Purpose: list startup profiles.
- Query: optional funding stage, technology, industry, pilot readiness.
- Output: serialized startup profile list.
- Database: Startup query.
- Frontend: no current screen directly calls this; matching and detail use other endpoints.

#### `GET /api/startups/{startup_id}`

- Purpose: retrieve one startup by public string ID.
- Output: serialized startup profile.
- Database: Startup lookup.
- Frontend: Startup Detail and Pilot Plan.

### Challenge analysis and lifecycle

#### `POST /api/challenges/analyze`

- Purpose: analyze a challenge input.
- Input: title, problem description, objectives, department, location, expected outcome, positive budget, positive pilot duration.
- Output: AI or demo structured analysis.
- Database: none.
- Frontend: Create Challenge.

#### `POST /api/challenges`

- Purpose: create a challenge and related KPIs.
- Input: challenge fields, KPI list, AI-generated flag.
- Output: new challenge ID, title, status, KPI IDs/names/approval states.
- Database: inserts Challenge and KPI rows.
- Frontend: Create Challenge.

#### `GET /api/challenges`

- Purpose: list challenges.
- Input: none.
- Output: ID, title, department, location, status, budget, duration.
- Database: Challenge query ordered by created time descending.
- Frontend: Dashboard and Challenges.

#### `GET /api/challenges/{challenge_id}`

- Purpose: detailed challenge and KPI retrieval.
- Output: full challenge fields and KPI definitions.
- Database: Challenge and related KPI rows.
- Frontend: AI Processing, Challenge Output, Readiness, Startup Discovery, Pilot Plan.

#### `GET /api/challenges/{challenge_id}/readiness`

- Purpose: calculate readiness checklist.
- Output: completed count, total, can_publish, checklist items.
- Database: Challenge, KPI, Approval.
- Frontend: AI Processing and Readiness.

#### `POST /api/challenges/{challenge_id}/publish`

- Purpose: publish a ready challenge.
- Input: none.
- Output: challenge ID and `PUBLISHED` status.
- Database: updates Challenge status after readiness validation.
- Frontend: Readiness.

### Matching

#### `GET /api/challenges/{challenge_id}/matches`

- Purpose: calculate and return startup matches.
- Query: minimum score, funding stage, technology, industry, pilot readiness.
- Output: status, message, domains, required capabilities, coverage percentage, recommended startups, partial matches, next action.
- Database: reads Challenge and Startup.
- Service: `matching_service.score_startup()` and coverage helpers.
- Frontend: AI Processing, Challenge Output, Startup Discovery, Startup Detail.

The endpoint refreshes `StartupMatch` rows for the selected challenge while returning the calculated response.

### Approvals and KPI approval

#### `POST /api/challenges/{challenge_id}/approvals`

- Purpose: create or update one approval category.
- Input: approval type, status, approver, comments.
- Database: inserts or updates Approval.
- Frontend: Readiness.

#### `POST /api/challenges/{challenge_id}/kpis/{kpi_id}/approve`

- Purpose: approve one KPI.
- Input: path IDs only.
- Database: sets KPI approved to true.
- Frontend: Readiness.

### Pilots

#### `GET /api/pilots`

- Purpose: list pilots visible to the authenticated user.
- Government users receive the government pilot list. Pilot users receive only pilots linked to their accepted invitation.

#### `POST /api/challenges/{challenge_id}/startup-invitations`

- Purpose: invite one matched startup to participate in a challenge.
- Query: internal numeric `startup_id`.
- Input: optional invitation `message`.
- Database: persists `StartupSelection`, `PilotInvitation` with `INVITED` status, `Notification`, and activity.
- Delivery: sends the notification to the mapped pilot account and emits a user-scoped WebSocket event when online.
- Duplicate behavior: returns `409` when an invitation for the same challenge/startup is already pending.
- Frontend: Startup Detail.

#### `GET /api/pilot-invitations`

- Purpose: list invitations belonging to the authenticated government or pilot user.
- Output: invitation status, message, response data, challenge details, startup details, and KPI information.
- Frontend: Startup Detail and Pilot Invitations.

#### `GET /api/pilot-invitations/{invitation_id}`

- Purpose: retrieve one private invitation.
- Restriction: only the government sender or assigned pilot user can access it; other users receive `404`.

#### `POST /api/pilot-invitations/{invitation_id}/accept`

- Purpose: accept an invitation as the assigned pilot user.
- Database: sets `ACCEPTED`, records response time, creates or links one `CONFIRMED` pilot, and notifies the government user.

#### `POST /api/pilot-invitations/{invitation_id}/decline`

- Purpose: decline an invitation as the assigned pilot user.
- Input: optional response comment.
- Database: sets `DECLINED`, stores the comment/time, and notifies the government user.

#### `POST /api/pilot-invitations/{invitation_id}/clarification`

- Purpose: request clarification as the assigned pilot user.
- Input: required question/comment.
- Database: sets `CLARIFICATION_REQUESTED`, stores the comment/time, and notifies the government user.

#### `POST /api/pilot-invitations/{invitation_id}/clarification-response`

- Purpose: answer a clarification request as the government sender.
- Input: required response message.
- Database: stores the government response and notifies the assigned pilot user.

#### `GET /api/notifications`

- Purpose: return persistent notifications for the authenticated user, newest first.

#### `PATCH /api/notifications/{notification_id}/read`

- Purpose: mark one owned notification read without deleting it.

#### `WebSocket /api/notifications/ws?token={token}`

- Purpose: deliver new notifications to the authenticated user while connected.
- Security: each socket is registered by authenticated user ID; events are never broadcast to unrelated users.

#### `POST /api/pilots`

- Purpose: compatibility endpoint to create/reuse the pilot after invitation acceptance.
- Input: challenge ID, internal startup ID, location, budget, duration, start date.
- Output: confirmed pilot summary.
- Restriction: requires an `ACCEPTED` invitation and reuses its pilot when already created; it does not activate the pilot.

#### `GET /api/pilots/{pilot_id}`

- Purpose: return time-sensitive pilot state.
- Output: status, dates, current day, remaining days, progress, milestone counts, issue count, evaluation availability.
- Database: Pilot and refreshed issues.
- Frontend: Pilot Dashboard, Pilot Plan context, Evaluation context.

#### `POST /api/pilots/{pilot_id}/start`

- Purpose: explicitly start a confirmed pilot as its assigned pilot user.
- Database: changes `CONFIRMED` to `ACTIVE`, initializes operational checkpoints/milestones, and updates challenge status.
- Restriction: the pilot must belong to the authenticated pilot through an accepted invitation.
- Frontend: Pilot Dashboard.

#### `GET /api/pilots/{pilot_id}/plan`

- Purpose: return pilot, challenge, startup, milestones, and KPI context.
- Database: Pilot, Challenge, Startup, Milestone, KPI data.
- Frontend: Pilot Dashboard and Evaluation.

#### `GET /api/pilots/{pilot_id}/milestones`

- Purpose: list pilot milestones.
- Database: Milestone rows.
- Frontend: no direct current call; plan endpoint includes milestones.

#### `PATCH /api/pilots/{pilot_id}/milestones/{milestone_id}`

- Purpose: update milestone status.
- Query: required `status`, allowed `PENDING`, `IN_PROGRESS`, `COMPLETED`.
- Database: updates Milestone and recalculates Pilot milestone count.
- Frontend: no current control calls this endpoint.

#### `POST /api/pilots/{pilot_id}/complete`

- Purpose: manually complete synthetic demo pilots.
- Input: path ID.
- Database: sets Pilot completed, completes milestones.
- Restriction: startup data source must start with `synthetic`.
- Frontend: no current button calls it.

### KPI monitoring and uploads

#### `GET /api/pilots/{pilot_id}/kpis`

- Purpose: return KPI baselines, current values, targets, achievement, status, and trend values.
- Database: KPI and PilotKPIData.
- Frontend: Pilot Dashboard and Evaluation.

#### `POST /api/pilots/{pilot_id}/data`

- Purpose: upload pilot measurement CSV.
- Input: multipart file with `.csv` filename; CSV must contain `date` and recognized KPI columns.
- Processing: Pandas date parsing and numeric validation.
- Database: inserts or replaces dated PilotKPIData and refreshes issues.
- Frontend: Pilot Dashboard.

#### `GET /api/pilots/{pilot_id}/issues`

- Purpose: return issues after refresh.
- Database: PilotIssue and related KPI values.
- Frontend: Pilot Dashboard and Evaluation.

### Evaluation and decisions

#### `POST /api/pilots/{pilot_id}/evaluate`

- Purpose: calculate and store evaluation.
- Input: path ID.
- Database: inserts Evaluation; sets Pilot status to `COMPLETED`.
- Frontend: Evaluation fallback when no report exists.

#### `GET /api/pilots/{pilot_id}/evaluation`

- Purpose: retrieve latest evaluation.
- Database: Evaluation and Pilot milestone values.
- Frontend: Evaluation.

#### `POST /api/pilots/{pilot_id}/decision`

- Purpose: record final decision.
- Input: decision and comments.
- Allowed values: SCALE_UP, RETEST, STOP.
- Database: updates latest Evaluation decision fields.
- Frontend: Evaluation buttons.

## 17. Data Flow

### General request flow

```text
React screen state and user action
        ↓
frontend/src/lib/api.ts or direct fetch for file upload
        ↓
FastAPI route in backend/app/main.py
        ↓
service/helper logic and SQLAlchemy session
        ↓
SQLite by default, or configured DATABASE_URL
        ↓
JSON response
        ↓
React state update and UI rendering
```

### Challenge creation flow

```text
CreateChallenge form
        ↓
POST /api/challenges/analyze
        ↓
ai_service.analyze_challenge()
        ↓
OpenAI JSON or deterministic demo_analysis()
        ↓
Frontend receives objectives and suggested KPIs
        ↓
POST /api/challenges
        ↓
Challenge + KPI rows
        ↓
AI Processing and Challenge Output screens
```

### Startup discovery flow

```text
Startup Discovery filter state
        ↓
GET /api/challenges/{id}/matches?filters
        ↓
FastAPI loads Challenge and Startup rows
        ↓
matching_service filters and scores startups
        ↓
JSON recommended/partial result groups
        ↓
Frontend graph nodes and filter count
```

This is calculated result generation. The endpoint does not persist returned match rows in `startup_matches`.

### Readiness and publication flow

```text
Readiness screen
        ↓
GET readiness
        ↓
Backend checks challenge text, KPI approval, and Approval rows
        ↓
Complete buttons create approval records or approve KPIs
        ↓
POST publish
        ↓
Challenge.status = PUBLISHED
        ↓
Startup Discovery
```

### Pilot invitation and launch flow

```text
Startup Detail
        ↓
POST /api/challenges/{id}/startup-invitations
        ↓
PilotInvitation: INVITED
Notification row for mapped pilot user
Optional authenticated WebSocket event
        ↓
Pilot user reviews invitation
        ↓
ACCEPT / DECLINE / CLARIFICATION_REQUESTED
        ↓
ACCEPTED → Pilot: CONFIRMED
        ↓
POST /api/pilots/{id}/start
        ↓
Pilot: ACTIVE
Milestone/checkpoint initialization
        ↓
Pilot Dashboard GETs
```

### Pilot CSV flow

```text
CSV selected in browser
        ↓
Frontend FormData upload
        ↓
POST /api/pilots/{id}/data
        ↓
Pandas parses dates and numeric KPI columns
        ↓
Recognized columns match KPI names exactly
        ↓
PilotKPIData rows inserted/replaced
        ↓
refresh_issues()
        ↓
Pilot Dashboard reloads pilot, KPI, issue, and plan data
```

### Evaluation flow

```text
Pilot Dashboard
        ↓
Evaluation becomes available by date or COMPLETED status
        ↓
GET evaluation
        ↓
If absent, POST evaluate
        ↓
KPI, milestone, data quality, and issue calculations
        ↓
Evaluation row + Pilot.status = COMPLETED
        ↓
Decision POST
        ↓
Evaluation decision fields updated
```

## 18. Static vs Dynamic Functionality

### Green: dynamically connected

- Dashboard statistic counts.
- Challenge list and challenge card data.
- Challenge creation API calls.
- Challenge analysis response.
- Challenge detail and KPI data.
- Readiness checklist data.
- KPI approval and approval records.
- Publish validation and challenge status update.
- Startup profile retrieval.
- Match results, filtering, scores, groups, strengths, gaps, and explanations.
- Selected startup match score on Startup Detail.
- Invitation creation against selected challenge and startup.
- Startup invitation responses and confirmed-pilot creation.
- Pilot creation/start against an accepted invitation.
- Pilot dates and calculated time progress.
- KPI current values, targets, achievement, and status.
- CSV parsing and measurement storage.
- Issue creation and resolution logic.
- Evaluation score and recommendation.
- Evaluation decision persistence.
- Invitation creation, response transitions, clarification replies, and confirmed-pilot linking.
- Notification persistence, read state, and authenticated WebSocket refresh.

### Yellow: partially dynamic or demo-backed

- AI Processing task progress is derived from data existence, not an async process.
- AI challenge analysis is real OpenAI only when configured; default fallback is deterministic.
- Startup matching is deterministic/rule-based despite AI-oriented product wording.
- Startup Detail profile scorecard mixes database values with frontend display formulas.
- Pilot KPI values may be synthetic at launch.
- Pilot trend chart derives series from KPI names and does not represent a general time series.
- Evaluation summary is fixed demo text; scores are rule-based.
- Quick actions for pilots/reports rely on app-level selected pilot ID rather than a pilot list.
- Sidebar direct access can open screens without a freshly selected context.
- Challenge filter statuses exist in UI but not all are produced by the visible workflow.

### Red: presentation/static or currently non-functional

- “Regenerate” does not regenerate.
- “Save Draft” is not a separate draft operation; it uses the AI create path.
- Selected additional tags are not submitted or stored.
- Creation stepper does not track actual stages.
- Dashboard featured challenge has no actual match score display.
- Dashboard user profile is static.
- Startup avatar initials are hardcoded.
- Startup graph coordinates are visual layout, not relationship data.
- Export Report has no action.
- Pilot pending items panel is hardcoded and does not block launch.
- Pilot evaluation criteria copy is hardcoded and may not match actual data.
- Pilot activity is not a complete audit log.
- No startup registration, procurement, contract, or external government-system integration is present. Invitation, acceptance, clarification, and persistent notification workflows are implemented.
- Settings sidebar item is rendered but intentionally does not navigate.

## 19. Current Limitations

### Integration and workflow limitations

- Frontend navigation is state-based and not URL-addressable.
- Selected challenge and pilot context are held in React state and are lost on refresh.
- Authentication and government/pilot role checks are implemented through bearer sessions.
- The app does not have startup self-registration or onboarding; demo startup records map to provisioned pilot accounts.
- Startup selection is persisted through `StartupSelection` when an invitation is sent.
- No challenge edit, delete, archive, or general status-management API is present.
- The visible frontend does not expose milestone updates or manual pilot completion.
- Final decisions do not trigger downstream processes.

### AI and scoring limitations

- OpenAI is optional and not required for the demo.
- Demo analysis is keyword and template based.
- Startup matching is deterministic and rule-based, not a trained or embedding-based AI model.
- Security is returned as a score but is excluded from the weighted total.
- Score explanations are generated from rules and templates.
- Evaluation “AI summary” is demo text; evaluation scoring is deterministic.

### Data and infrastructure limitations

- SQLite is the default database.
- PostgreSQL is possible through `DATABASE_URL` and `psycopg2-binary`, but no deployment configuration or migration system is shown.
- `create_all` and a small ad hoc SQLite migration are used instead of a full migration framework.
- Startup data is imported from a CSV and the repository includes a 300-record dataset expectation.
- Pilot measurements can be synthetic demo data.
- There is no live sensor, IoT, fleet, finance, legal, identity, or procurement integration. Notifications are persisted in the application database and delivered through the lightweight in-process WebSocket mechanism.

### Presentation limitations

- Several controls are visual only.
- Some labels and static copy imply broader capabilities than the connected implementation provides.
- The frontend uses hardcoded user identity and some hardcoded pilot explanatory content.
- The “six KPIs”, “90 days”, and “75% minimum” pilot text is not dynamically tied to the selected pilot.

## 20. Demo Readiness

### READY

These features can be safely demonstrated when the backend is running and the database contains the expected startup data:

- Dashboard counters and challenge list.
- Challenge browsing, search, and status filters for statuses that exist.
- Challenge creation with deterministic demo analysis.
- Stored challenge output and generated KPI display.
- Readiness checklist approval flow.
- Challenge publication after completing all checks.
- Startup discovery and calculated matching.
- Startup profile and selected challenge match score.
- Pilot plan review.
- Pilot invitation creation and startup response.
- Persistent notifications with online WebSocket delivery and offline API retrieval.
- Confirmed pilot creation and explicit pilot start.
- Pilot date progress display.
- KPI display and achievement calculation.
- CSV upload with validation and measurement storage.
- Issue creation/resolution based on KPI values.
- Evaluation after the pilot is eligible.
- Recording SCALE_UP, RETEST, or STOP.

### PARTIALLY READY

- OpenAI-enhanced analysis: requires valid environment configuration and successful external API access.
- Dashboard quick actions: safest when a valid challenge/pilot context has already been selected.
- Pilot trends: visually functional but based on name matching and limited series construction.
- Evaluation: functional score calculation, but demo summary and synthetic data caveats apply.
- PostgreSQL: supported in configuration shape but not demonstrated as a deployed environment.
- Pilot completion and milestone management: backend endpoints exist, but the current frontend does not expose their controls.

### NOT READY AS A PRODUCTION FEATURE

- Export Report.
- Settings.
- Startup registration and startup self-service onboarding.
- Real legal, IPR, governance, procurement, or budget approvals.
- Automatic scale-up deployment.
- Automatic retest-pilot creation.
- Automatic stop/closure workflow.
- Live operational or sensor integrations.
- Production-grade audit trail, multi-instance WebSocket fan-out, and external notification channels.

## 21. GOVINNOVATE in One Story

### Simple explanation

Imagine a city has a problem: garbage trucks sometimes take inefficient routes and miss some streets.

GOVINNOVATE lets a government officer write down that problem. The system helps organize the problem, suggests ways to measure success, and checks whether the challenge is ready to publish. It then looks through a list of startups and gives each one a score based on how well it appears to fit the problem, its technology, its experience, its readiness, its cost, and its ability to grow.

The officer can choose a startup and invite it to a small pilot instead of immediately buying a large system. The startup receives a persistent notification, reviews the challenge and proposed terms, and can accept, decline, or ask for clarification. Only after acceptance and an explicit start does the pilot become active; during the pilot, the officer watches dates, milestones, measurements, and issues. At the end, GOVINNOVATE calculates a score and records whether the officer wants to scale the solution, test it again, or stop it.

### Technical version

GOVINNOVATE is a React frontend over a FastAPI API. Challenges, KPIs, startups, pilots, measurements, issues, approvals, milestones, and evaluations are modeled in SQLAlchemy. Optional OpenAI analysis structures a challenge; deterministic services calculate matching, readiness, KPI achievement, issues, pilot progress, and evaluation.

## 22. 1-Minute Judge Explanation

GOVINNOVATE is an AI-assisted government innovation workflow that helps departments move from a real operational problem to an evidence-based pilot decision. An officer creates a challenge from a problem statement. The system analyzes the challenge, suggests KPIs, checks readiness, and helps discover startups using a transparent multi-factor score covering problem fit, capabilities, technology, experience, readiness, budget, technical maturity, and scalability. After selecting a startup, the officer sends a persisted pilot invitation with an optional message. The startup receives the opportunity through the notification API or a user-scoped WebSocket, then accepts, declines, or requests clarification. Acceptance creates a confirmed pilot; only an explicit startup launch changes it to active. Pilot values can be uploaded through CSV, issues are raised when KPI performance falls behind target, and a completed pilot receives a calculated evaluation and recommendation. The officer then records Scale Up, Retest, or Stop. The current implementation is a working prototype with optional OpenAI analysis, deterministic fallback logic, SQLite by default, and demo/synthetic pilot measurements.

## 23. 3-Minute Judge Explanation

Government departments often have important problems but lack a consistent way to turn those problems into testable innovation challenges. GOVINNOVATE provides that structure.

The journey starts with a department entering a problem, its location, expected outcome, budget, and pilot duration. The challenge analysis service can use OpenAI to produce a structured problem profile, objectives, relevant capabilities, technologies, risks, and KPI suggestions. When OpenAI is not configured, the application remains usable through deterministic demo analysis, which identifies domains and uses templates.

The challenge is stored together with KPI records. Before publication, GOVINNOVATE evaluates nine readiness checks, including problem clarity, KPI approval, budget approval, legal and IPR/data approval, stakeholder sign-off, and review-board approval. The current demo represents these approvals as database records, so the workflow can demonstrate the gating logic even though it is not connected to real government approval systems.

Once published, the officer explores startups. Matching is transparent: the backend calculates problem-domain fit, capability fit, technology fit, industry fit, government experience, pilot readiness, budget feasibility, technical capability, and scalability. The weighted total is sorted into strong, partial, or unsuitable results. This is important because the score is explainable and can show strengths and gaps rather than acting as an unexplained recommendation. In the current implementation the matching is deterministic rule-based logic, while OpenAI is only optional for challenge analysis.

The officer opens a startup detail page, reviews its database profile and challenge-specific score, and sends an invitation with an optional message. The invitation references the original challenge and startup records, creates a persistent startup notification, and can be delivered live to the authenticated startup account. The startup reviews the opportunity and responds. Acceptance creates a confirmed relationship between the challenge and startup; an explicit start then calculates dates, creates milestones, and initializes KPI operations. During monitoring, the officer sees date-based progress, KPI current values, targets, achievement percentages, and issue counts. Pilot measurements can be uploaded as CSV files. The backend validates the dates and numeric values, stores the measurements, and checks whether each KPI is on track. Issues are opened when values are worse than targets and resolved when later values improve.

When the pilot reaches its end date, or has been explicitly completed through the backend demo endpoint, the system calculates KPI achievement, milestone achievement, data quality, and operational performance. It combines those components into an overall score and produces a SCALE_UP, RETEST, or STOP recommendation. The official user decision is then stored separately, recognizing that the recommendation is decision support and that government officials retain authority. The prototype demonstrates the complete logic from problem formulation to invitation, startup response, pilot evidence, and decision support. Authentication, role enforcement, persistent notifications, and lightweight real-time delivery are implemented; production procurement, live operational systems, external notification channels, and automatic deployment actions remain outside the current implementation.

## 24. Complete Flow Diagram

```text
Government Department Problem
          |
          v
Dashboard
          |
          v
Create Challenge
          |
          +--> POST /api/challenges/analyze
          |        |
          |        +--> OpenAI when configured
          |        +--> deterministic demo fallback otherwise
          |
          +--> POST /api/challenges
                   |
                   +--> Challenge row
                   +--> KPI rows
          |
          v
AI Processing Status View
          |
          v
Challenge Output
          |
          v
Readiness Check
          |
          +--> approve KPI rows
          +--> create/update Approval rows
          |
          v
POST /api/challenges/{id}/publish
          |
          +--> Challenge.status = PUBLISHED
          |
          v
Startup Discovery
          |
          v
GET /api/challenges/{id}/matches
          |
          +--> filter Startup rows
          +--> calculate deterministic match scores
          +--> return recommended/partial results
          |
          v
Startup Detail
          |
          v
POST /api/challenges/{id}/startup-invitations
          |
          +--> PilotInvitation = INVITED
          +--> Notification persisted for mapped pilot user
          +--> WebSocket event when startup is online
          |
          v
Pilot Invitations
          |
          +--> ACCEPTED
          +--> DECLINED
          +--> CLARIFICATION_REQUESTED
          |
          v
ACCEPTED → Pilot = CONFIRMED
          |
          v
POST /api/pilots/{id}/start
          |
          +--> Pilot = ACTIVE
          +--> four Milestone rows
          +--> checkpoint initialization
          +--> issue refresh
          |
          v
Pilot Dashboard
          |
          +--> date-based progress
          +--> KPI monitoring
          +--> milestone display
          +--> CSV upload
          |
          v
Pilot KPI Data
          |
          +--> current values
          +--> achievement percentages
          +--> OPEN/RESOLVED issue detection
          |
          v
Evaluation Eligible by End Date or COMPLETED Status
          |
          v
Pilot Evaluation
          |
          +--> KPI score
          +--> milestone score
          +--> data quality score
          +--> operational score
          +--> overall score
          +--> recommendation
          |
          v
Government Decision
          |
          +--> SCALE_UP
          +--> RETEST
          +--> STOP
          |
          v
Decision stored on Evaluation
          |
          +--> no automatic deployment, retest, closure, or procurement action
```

## 25. Final Summary

GOVINNOVATE currently contains a connected prototype workflow for government challenge creation, optional AI-assisted analysis, readiness gating, startup matching, pilot invitation and response, confirmed-pilot launch, KPI measurement, issue detection, evaluation, and decision recording.

Its strongest genuinely functional areas are:

- FastAPI and SQLAlchemy persistence.
- Challenge and KPI creation.
- Deterministic fallback analysis.
- Explainable startup matching.
- Readiness and publication gating.
- Pilot creation and date progress.
- CSV measurement ingestion.
- KPI achievement and issue detection.
- Rule-based pilot evaluation and decision persistence.

Its most important caveats are:

- The frontend is screen-state navigation rather than URL routing.
- Several visible controls are presentation-only.
- OpenAI is optional; fallback analysis is deterministic.
- Matching and evaluation are rule-based calculations.
- Pilot measurements may be synthetic.
- Real external approvals, procurement, live integrations, exports, external notification channels, and automated post-decision workflows are not present. Application authentication, role enforcement, persisted notifications, and invitation responses are implemented.

For a demo, the application can credibly be presented as an AI-assisted, transparent prototype for taking a government problem through challenge design, startup discovery, controlled pilot monitoring, and evidence-based decision support. It should not be presented as a production procurement or live municipal operations system without clearly stating these limitations.

## Repository Evidence

The report is based on these implementation areas:

- [frontend/src/App.tsx](frontend/src/App.tsx)
- [frontend/src/components/Sidebar.tsx](frontend/src/components/Sidebar.tsx)
- [frontend/src/screens/Dashboard.tsx](frontend/src/screens/Dashboard.tsx)
- [frontend/src/screens/Challenges.tsx](frontend/src/screens/Challenges.tsx)
- [frontend/src/screens/CreateChallenge.tsx](frontend/src/screens/CreateChallenge.tsx)
- [frontend/src/screens/AIProcessing.tsx](frontend/src/screens/AIProcessing.tsx)
- [frontend/src/screens/ChallengeOutput.tsx](frontend/src/screens/ChallengeOutput.tsx)
- [frontend/src/screens/ReadinessCheck.tsx](frontend/src/screens/ReadinessCheck.tsx)
- [frontend/src/screens/StartupDiscovery.tsx](frontend/src/screens/StartupDiscovery.tsx)
- [frontend/src/screens/StartupDetail.tsx](frontend/src/screens/StartupDetail.tsx)
- [frontend/src/screens/PilotPlan.tsx](frontend/src/screens/PilotPlan.tsx)
- [frontend/src/screens/PilotDashboard.tsx](frontend/src/screens/PilotDashboard.tsx)
- [frontend/src/screens/EvaluationScale.tsx](frontend/src/screens/EvaluationScale.tsx)
- [frontend/src/lib/api.ts](frontend/src/lib/api.ts)
- [backend/app/main.py](backend/app/main.py)
- [backend/app/database.py](backend/app/database.py)
- [backend/app/models.py](backend/app/models.py)
- [backend/app/ai_service.py](backend/app/ai_service.py)
- [backend/app/matching_service.py](backend/app/matching_service.py)
- [backend/import_startups.py](backend/import_startups.py)
- [backend/data/startups.csv](backend/data/startups.csv)
- [backend/tests/test_api.py](backend/tests/test_api.py)
- [backend/test_matching_unit.py](backend/test_matching_unit.py)
- [backend/test_comprehensive.py](backend/test_comprehensive.py)
