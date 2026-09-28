# Integration / Final Testing Plan - Mongaz Backend

## Overview
This document outlines the integration testing plan for the Mongaz backend. The plan covers all critical end-to-end user flows across all user roles (Customer, Provider, Admin) and system components.

---

## Test Environment Setup

### Prerequisites
- MongoDB running on localhost:27017 (database: `mongaz`)
- Backend server running on port 5000
- Test users pre-seeded:
  - **Customer**: phone `01012345678`, password `123456`
  - **Provider**: phone `01098765432`, password `123456`
  - **Admin**: phone `01000000001`, password `admin123`

### Test Data Requirements
- At least 1 active service (e.g., "سباكة" / Plumbing)
- Test provider with serviceIds matching test service
- Test provider verification status: "approved"

---

## Test Categories

### 1. Authentication & Authorization Flows

#### 1.1 Customer Registration & Login
| Step | Action | Expected Result | PASS Criteria |
|------|--------|-----------------|---------------|
| 1 | POST `/api/auth/register/customer` with valid data | 201, user created with role=customer, token returned | Status 201, token present, role=customer |
| 2 | POST `/api/auth/register/customer` with duplicate phone | 409 Conflict | Status 409, error message about duplicate |
| 3 | POST `/api/auth/register/customer` with invalid phone format | 422 Validation Error | Status 422, validation error for phone |
| 4 | POST `/api/auth/login` with valid credentials | 200, token returned | Status 200, token present, role=customer |
| 5 | POST `/api/auth/login` with wrong password | 401 Unauthorized | Status 401, error message about invalid credentials |
| 6 | GET `/api/auth/me` with valid token | 200, user data returned | Status 200, user object with correct data |
| 7 | GET `/api/auth/me` without token | 401 Unauthorized | Status 401 |

#### 1.2 Provider Registration & Login
| Step | Action | Expected Result | PASS Criteria |
|------|--------|-----------------|---------------|
| 1 | POST `/api/auth/register/provider` with valid data (incl. serviceIds, serviceAreas, experienceYears, inspectionFee) | 201, user created with role=provider, ProviderProfile created with verificationStatus=pending | Status 201, token present, role=provider, ProviderProfile exists with pending status |
| 2 | POST `/api/auth/login` with provider credentials | 200, token returned | Status 200, token present, role=provider |

#### 1.3 Admin Login
| Step | Action | Expected Result | PASS Criteria |
|------|--------|-----------------|---------------|
| 1 | POST `/api/auth/login` with admin credentials | 200, token with role=admin | Status 200, token present, role=admin |

#### 1.4 Rate Limiting
| Endpoint | Limit | Test | PASS Criteria |
|----------|-------|------|---------------|
| POST `/api/auth/login` | 5 req/15min | 6 failed logins | 5×401, 6th=429 |
| POST `/api/auth/register/customer` | 10 req/15min | 11 requests | 10×201/422, 11th=429 |
| POST `/api/auth/register/provider` | 10 req/15min | 11 requests | 10×201/422, 11th=429 |
| POST `/api/auth/forgot-password` | 3/hr | 4 requests | 3×200, 4th=429 |
| POST `/api/auth/register/customer` | 10 req/15min | 11 requests | 10×201/422, 11th=429 |

#### 1.5 Password Reset Flow
| Step | Action | Expected Result | PASS Criteria |
|------|--------|-----------------|---------------|
| 1 | POST `/api/auth/forgot-password` with valid phone | 200, OTP generated/logged | Status 200 |
| 2 | POST `/api/auth/reset-password` with valid OTP | 200, password updated | Status 200 |
| 2 | POST `/api/auth/reset-password` with invalid OTP | 400 Bad Request | Status 400 |
| 3 | POST `/api/auth/reset-password` with expired OTP | 400 Bad Request | Status 400 |

---

### 2. Service & Provider Discovery

#### 2.1 Service Listing
| Step | Action | Expected Result | PASS Criteria |
|------|--------|-----------------|---------------|
| 1 | GET `/api/services` (public) | 200, array of active services only | Status 200, only services with isActive=true |
| 2 | GET `/api/services?isActive=false` (admin) | 200, all services | Status 200, includes inactive |

#### 2.2 Provider Search & Profile
| Step | Action | Expected Result | PASS Criteria |
|------|--------|-----------------|---------------|
| 1 | GET `/api/providers?serviceId=xxx` | 200, filtered providers | Status 200, only approved providers with matching service |
| 2 | GET `/api/providers?verificationStatus=approved` | 200, only approved | Status 200, only verificationStatus=approved |
| 3 | GET `/api/providers/:id` (valid) | 200, provider profile | Status 200, full profile with services, rating, reviews |
| 4 | GET `/api/providers/:id` (invalid ID) | 422 Validation Error | Status 422 |
| 5 | GET `/api/providers/:id` (non-existent) | 404 Not Found | Status 404 |

---

### 3. Service Request Lifecycle

#### 3.1 Request Creation (Customer)
| Step | Action | Expected Result | PASS Criteria |
|------|--------|-----------------|---------------|
| 1 | POST `/api/requests` (authenticated customer, valid data) | 201, request created with status=PENDING | Status 201, request object with status=PENDING, images array |
| 2 | POST `/api/requests` with invalid serviceId | 400/422 Error | Status 422/400 |
| 3 | POST `/api/requests` with inactive provider | 400 Error | Status 400, provider not approved message |
| 4 | POST `/api/requests` with >3 images | 422 Validation Error | Status 422, max 3 images error |

#### 3.2 Request State Machine (Valid Transitions)
| Current Status | Action | Next Status | PASS Criteria |
|----------------|--------|-------------|---------------|
| PENDING | Provider accepts | ACCEPTED | Status=ACCEPTED, statusHistory updated |
| PENDING | Provider rejects | REJECTED | Status=REJECTED, rejectionReason saved |
| PENDING | Customer cancels | CANCELLED | Status=CANCELLED |
| ACCEPTED | Provider → ON_THE_WAY | ON_THE_WAY | Status=ON_THE_WAY, history updated |
| ON_THE_WAY | Provider → ARRIVED | ARRIVED | Status=ARRIVED |
| ARRIVED | Provider → STARTED | STARTED | Status=STARTED |
| STARTED | Provider → COMPLETED | COMPLETED | Status=COMPLETED, completedAt set |
| COMPLETED | Customer rates | RATED | Status=RATED, review created |

#### 3.3 Invalid Transitions (Must Fail)
| Current Status | Invalid Action | Expected | PASS Criteria |
|----------------|----------------|----------|---------------|
| PENDING | Customer tries to complete | 409/400 | Status 409/400, error about invalid transition |
| ACCEPTED | Customer tries to accept | 409/400 | Status 409/400 |
| REJECTED | Provider tries to accept | 409/400 | Status 409/400 |
| COMPLETED | Provider tries to start | 409/400 | Status 409/400 |

#### 3.4 Request Access Control
| Role | Action | Expected | PASS Criteria |
|------|--------|----------|---------------|
| Customer | GET `/api/requests/my` | 200, own requests only | Status 200, only own requests |
| Provider | GET `/api/requests/my` | 200, assigned requests only | Status 200, only provider's requests |
| Customer | GET `/api/requests/:id` (own) | 200 | Status 200 |
| Customer | GET `/api/requests/:id` (other's) | 403 Forbidden | Status 403 |
| Provider | GET `/api/requests/:id` (assigned) | 200 | Status 200 |
| Provider | GET `/api/requests/:id` (not assigned) | 403 Forbidden | Status 403 |
| Admin | GET `/api/requests/:id` (any) | 200 | Status 200 |

---

### 4. Provider Dashboard & Management

#### 4.1 Dashboard Stats
| Step | Action | Expected Result | PASS Criteria |
|------|--------|-----------------|---------------|
| 1 | GET `/api/providers/dashboard/stats` (provider) | 200, stats object | Status 200, counts for pending/active/completed |

#### 4.2 Request Management
| Endpoint | Role | Expected | PASS Criteria |
|----------|------|----------|---------------|
| GET `/api/providers/dashboard/requests/incoming` | Provider | 200, PENDING requests only | Status 200, only PENDING |
| GET `/api/providers/dashboard/requests/active` | Provider | 200, active requests | Status 200, statuses ACCEPTED/ON_THE_WAY/ARRIVED/STARTED |
| GET `/api/providers/dashboard/requests/completed` | Provider | 200, completed only | Status 200, COMPLETED/RATED |
| GET `/api/providers/dashboard/reviews` | Provider | 200, reviews | Status 200 |

#### 4.3 Profile Management
| Action | Expected | PASS Criteria |
|--------|----------|---------------|
| GET `/api/providers/me` | 200, full profile | Status 200, profile with all editable fields |
| PATCH `/api/providers/me` (bio, experienceYears, serviceAreas, serviceIds, inspectionFee, availability) | 200, updated profile | Status 200, changes reflected in GET /me |
| PATCH `/api/providers/me` (verificationStatus) | 422/403 | 422/403, cannot modify |
| PATCH `/api/providers/me/availability` | 200, updated availability | Status 200, availability updated |

---

### 5. Chat / Socket.IO

#### 5.1 REST Chat API
| Action | Expected | PASS Criteria |
|--------|----------|---------------|
| POST `/api/conversations` (valid requestId) | 201, conversation created/retrieved | Status 201/200, conversation object |
| GET `/api/conversations` | 200, user's conversations | Status 200, array of conversations |
| GET `/api/conversations/:id` | 200, conversation with participants | Status 200 |
| GET `/api/conversations/:id/messages` | 200, messages array (oldest first) | Status 200, messages array |
| POST `/api/conversations/:id/messages` (text) | 201, message created | Status 201, message with text |
| POST `/api/conversations/:id/messages` (image) | 201, message with image | Status 201, message with image URL |
| POST `/api/conversations/:id/messages` (empty) | 422 validation error | Status 422 |
| Access other user's conversation | 403 Forbidden | Status 403 |

#### 5.2 Socket.IO Real-time
| Event | Action | Expected | PASS Criteria |
|-------|--------|----------|---------------|
| Connection | Connect with valid JWT | Connected, user attached | Socket connected, user data attached |
| `conversation:join` | Join valid conversation | Joined room | Success callback, room joined |
| `conversation:join` (invalid) | Join invalid conversation | Rejected | Error callback with message |
| `message:send` (text) | Send text message | Broadcast to room | Message received by other participant |
| `message:send` (image) | Send image | Broadcast to room | Message with image URL received |
| `message:send` (unauthorized) | Send to other's conversation | Rejected | Error callback |
| Disconnect | Close connection | Clean disconnect | No errors, clean disconnect |

---

### 6. Notifications

| Action | Expected | PASS Criteria |
|--------|----------|---------------|
| GET `/api/notifications` | 200, paginated notifications | Status 200, array with pagination |
| PATCH `/api/notifications/:id/read` | 200, notification marked read | Status 200, isRead=true |
| PATCH `/api/notifications/read-all` | 200, all marked read | Status 200, modifiedCount |
| Real-time notification on request create | Socket event `notification:new` | Event received by provider |

---

### 7. Ratings & Reviews

| Action | Expected | PASS Criteria |
|--------|----------|---------------|
| POST `/api/requests/:id/rating` (COMPLETED request) | 201, review created | Status 201, review created, request status=RATED |
| POST `/api/requests/:id/rating` (non-COMPLETED) | 409/400 | Status 409/400 |
| POST `/api/requests/:id/rating` (duplicate) | 409 Conflict | Status 409 |
| POST `/api/requests/:id/rating` (rating=0) | 422 Validation | Status 422 |
| POST `/api/requests/:id/rating` (rating=6) | 422 Validation | Status 422 |
| GET `/api/providers/:id/reviews` | 200, reviews array | Status 200, reviews array |
| Provider profile averageRating | Updated on new review | Average recalculated correctly |

---

### 8. Admin Operations

#### 7.1 Dashboard
| Endpoint | Expected | PASS Criteria |
|----------|----------|---------------|
| GET `/api/admin/dashboard/stats` | 200, stats object | Status 200, all counters present |

#### 7.2 User Management
| Action | Expected | PASS Criteria |
|--------|----------|---------------|
| GET `/api/admin/users` (paginated) | 200, paginated users | Status 200, pagination works |
| GET `/api/admin/users?role=provider` | 200, filtered | Status 200, only providers |
| GET `/api/admin/users?status=suspended` | 200, filtered | Status 200, only suspended |
| GET `/api/admin/users/:id` | 200, user details | Status 200 |
| PATCH `/api/admin/users/:id/status` | 200, status updated | Status 200 |

#### 7.3 Provider Verification
| Action | Expected | PASS Criteria |
|--------|----------|---------------|
| GET `/api/admin/providers?verificationStatus=pending` | 200, pending only | Status 200, all pending |
| GET `/api/admin/providers/:id` | 200, provider details | Status 200 |
| PATCH `/api/admin/providers/:id/verification` (approved) | 200, status=approved | Status 200, verificationStatus=approved |
| PATCH `/api/admin/providers/:id/verification` (rejected) | 200, status=rejected | Status 200, verificationStatus=rejected |
| PATCH `/api/admin/providers/:id/verification` (invalid status) | 422 Validation | Status 422 |

#### 7.4 Service Management
| Action | Expected | PASS Criteria |
|--------|----------|---------------|
| GET `/api/services` (admin) | 200, all services | Status 200 |
| POST `/api/services` | 201, service created | Status 201 |
| PUT `/api/services/:id` | 200, service updated | Status 200 |
| DELETE `/api/services/:id` | 200, soft delete (isActive=false) | Status 200, isActive=false |

---

### 9. Notifications & Real-time Events

| Event | Trigger | Socket Event | PASS Criteria |
|-------|---------|--------------|---------------|
| New request | Customer creates request | `notification:new` to provider | Provider receives notification |
| Request accepted | Provider accepts | `request:status_changed` to customer | Customer receives status update |
| Request rejected | Provider rejects | `notification:new` to customer | Customer receives notification |
| Status updates | Provider updates status | `request:status_changed` | Real-time status updates |
| New message | Message sent | `message:new` | Real-time message delivery |
| New rating | Customer rates | `notification:new` to provider | Provider receives rating notification |

---

### 10. Image Upload Security

| Test | Expected | PASS Criteria |
|------|----------|---------------|
| Valid JPEG/PNG/WebP/GIF | 201, file saved | Status 201, file URL returned |
| Invalid MIME (text/plain) | 422 | Status 422, error message |
| Invalid extension (.exe, .php) | 422 | Status 422 |
| File > 5MB | 422 | Status 422 |
| >3 images per request | 422 | Status 422 |
| Path traversal filename | 422/400 | Status 422/400 |
| Generated filename | UUID + ext | Stored filename is UUID |
| File served via `/uploads/images/` | 200, image served | Status 200, image loads |

---

## Test Execution Guidelines

### Test Execution Order
1. **Authentication & Rate Limiting** (run first, as they affect other tests)
2. **Service & Provider Discovery** (public APIs)
3. **Request Lifecycle** (depends on auth, providers)
4. **Provider Dashboard & Management**
5. **Chat (REST + Socket.IO)**
6. **Notifications**
7. **Ratings & Reviews**
8. **Admin Operations**
9. **Notifications & Real-time**
10. **Image Upload Security**
11. **Full Regression — DEFERRED — NOT PART OF THIS PASS**

### Test Data Management
- Use unique phone numbers per test run (timestamp-based)
- Clean up test data after each test suite
- Verify MongoDB is clean before/after test runs

### Test Reporting
For each test case, record:
- Test name
- Steps executed
- Expected result
- Actual result
- PASS/FAIL/NOT VERIFIED
- Screenshots/logs if applicable

---

## Implementation Reference / Expected Contract
All expected behaviors in this plan reference the current implementation in the `src/` directory. Testers should refer to the actual implementation code in `src/controllers/`, `src/services/`, `src/models/`, `src/routes/`, `src/middleware/`, and `src/sockets/` for the authoritative expected behavior. This plan does not define behavior independently of the implementation.

---

## Critical E2E Business Flow
This section defines the critical end-to-end user journey that must work end-to-end:

| Phase | Preconditions | Steps | Expected Result | PASS Evidence | FAIL Condition | NOT VERIFIED |
|-------|---------------|-------|-----------------|---------------|----------------|--------------|
| **A. Customer Onboarding** | Isolated test data; required service/provider test data exists or is created specifically for this run | 1. POST `/api/auth/register/customer`<br>2. POST `/api/auth/login`<br>3. GET `/api/services` → pick "سباكة"<br>4. GET `/api/providers?serviceId=...` → pick provider | 201 registration, 200 login + JWT, services list includes "سباكة", provider list includes approved provider with that service | Registration 201 + token, Login 200 + token, Services array contains "سباكة", Provider list non-empty with matching serviceId | Any step ≠ expected status, or missing token | Rate limited (429) / service missing / provider not approved |
| **B. Request Creation** | Customer logged in, valid providerId, serviceId | POST `/api/requests` with description, images (0-3), address, preferredTime | 201 Created, request.status=PENDING, requestNumber=MNZ-XXXX, providerId linked | 201 Created, response has requestNumber, status=PENDING | Status ≠ 201, missing requestNumber, status ≠ PENDING | Auth fails (401/403), validation 422, provider not found 404 |
| **C. Provider Notification** | Request created, provider logged in (separate client) | Provider receives real-time `notification:new` Socket.IO event | Socket receives `notification:new` with requestId, type=NEW_REQUEST | Socket event received with correct payload | No event / wrong payload / wrong room | Provider not connected / socket auth failed |
| **C2. Provider REST Polling** | Provider calls GET `/api/providers/dashboard/requests/incoming` | 200, array includes new request with status=PENDING | Array contains requestId, status=PENDING | Empty array / missing request | Provider not authenticated / role mismatch |
| **D. Provider Accept** | Provider calls POST `/api/requests/{id}/accept` | 200, status=ACCEPTED, statusHistory appended, `completedAt` null | Status 200, response.data.status=ACCEPTED, statusHistory includes ACCEPTED | Status ≠ 200, status ≠ ACCEPTED, no history entry | Request not PENDING / not provider's request |
| **E. Real-time Customer Notification** | Customer connected via Socket.IO | Customer receives `request:status_changed` → ACCEPTED | Socket event received with new status | No event / wrong status | Customer not connected / wrong room |
| **E2. REST Polling** | Customer GET `/api/requests/{id}` | 200, status=ACCEPTED | Response status=ACCEPTED | Status still PENDING / error | Wrong request ID / auth issue |
| **F. Status Transitions** | Provider sequentially: ON_THE_WAY → ARRIVED → STARTED → COMPLETED | Each PATCH `/api/requests/:id/status` returns 200, statusHistory appended | Each step: 200, statusHistory appended, next status only allowed | Wrong sequence (e.g., PENDING→COMPLETED) returns 409 | Skipped step / wrong actor / invalid status value |
| **G. Completion** | Provider sets COMPLETED | 200, status=COMPLETED, completedAt set | Status=COMPLETED, completedAt present, statusHistory has COMPLETED | completedAt missing / status not COMPLETED | Invalid transition / already RATED |
| **H. Chat Conversation** | Customer POST `/api/conversations` with requestId → 201 conversationId | Provider POST `/api/conversations` same requestId → returns SAME conversationId | Same conversationId returned | Different conversationIds / 404 / 403 | Request not COMPLETED / not participant |
| **H2. Text Message** | Customer POST `/api/conversations/{id}/messages` text="Hello" | 201, message.text="Hello", sender=customer | 201, message.text="Hello", senderId=customer | 422/403/404 / wrong sender | Not participant / empty text |
| **H3. Image Message** | Provider POST image via multipart | 201, message.image URL accessible | 201, image URL valid, accessible via GET | 422/413/415 / URL 404 | Invalid MIME / >5MB / >1 image / non-participant |
| **H4. Real-time Delivery** | Both parties connected via Socket.IO | Sender emits `message:send` → both receive `message:new` | Both clients receive `message:new` with same payload | Only sender receives / missing / wrong payload | Not joined room / auth fail / wrong room |
| **I. Customer Rating** | POST `/api/requests/{id}/rating` with 1-5 stars | 201, review created, request.status=RATED | 201, review created, request.status=RATED, provider averageRating updated | 409 (already rated) / 409 (not COMPLETED) / 422 (rating 0/6) | Wrong status / duplicate / invalid rating |
| **J2. Provider Stats Update** | After rating, GET `/api/providers/{id}` | averageRating recalculated, reviewsCount incremented | averageRating = avg(all), reviewsCount = count | Values unchanged / incorrect average | Review not linked / provider mismatch |
| **J3. Notifications** | Throughout: request created, accepted, status changes, messages, rating | `notification:new` / `request:status_changed` / `message:new` events received by correct parties | Each event received by correct user, correct type/payload | Missing event / wrong recipient / missing payload | User offline (queue?) / wrong room / auth fail |

---

## Implementation Reference / Expected Contract
All expected behaviors in this plan reference the current implementation in the `src/` directory. Testers should refer to the actual implementation code in `src/controllers/`, `src/services/`, `src/models/`, `src/routes/`, `src/middleware/`, and `src/sockets/` for the authoritative expected behavior. This plan does not define behavior independently of the implementation.

---

## PASS / FAIL / NOT VERIFIED Definitions
| Status | Definition |
|--------|------------|
| **PASS** | Test **executed**; actual result **matches** expected result exactly. |
| **FAIL** | Test **executed**; actual result **differs** from expected (wrong status, missing field, wrong payload, timeout, crash). |
| **NOT VERIFIED** | Test **not executed** (blocked by rate limit / missing preconditions / environment issue / test script bug / timeout). **Do not infer PASS from code inspection.** |

---

## Timeout Rule
| Scenario | Verdict |
|----------|---------|
| Test starts, system does not respond within expected behavior | **FAIL** |
| Timeout / environment prevents test from starting or makes execution impossible | **NOT VERIFIED** |

---

## Diagnostic First Pass = No Fixes
- Execute each flow **once**. Record PASS/FAIL/NOT VERIFIED.
- **Do NOT modify production code** during this pass.
- If FAIL → record root cause hypothesis, **stop**, do NOT modify production code.
- Fixes are applied only after review of diagnostic report and explicit approval.

---

## Test Data & Cleanup
- Use **isolated unique test data** (timestamp-suffixed phone numbers, unique descriptions).
- Clean **only test data created by the test**; do not wipe project data.
- Remove test files from `uploads/images/` after test run.
- Delete test conversations, messages, notifications, requests, reviews after each run.

---

## Go / No-Go Criteria
| Gate | Criteria |
|------|----------|
| **Proceed to Fix Phase** | All CRITICAL flows PASS or FAIL with documented root cause; no NOT VERIFIED on critical path |
| **Proceed to Full Regression** | All FAILs fixed & re-verified PASS; no NOT VERIFIED on critical path |

---

## Sign-off Criteria

---

## Sign-off Criteria

Milestone is complete when:
- [ ] All PASS criteria met with evidence
- [ ] No CRITICAL or HIGH severity issues remain
- [ ] All test cases documented with PASS/FAIL/NOT VERIFIED
- [ ] Regression suite passes without errors
- [ ] Test environment cleaned (no test data残留)
- [ ] Test plan document approved by QA lead