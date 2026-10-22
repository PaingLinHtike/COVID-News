# User Management System Plan

## Implementation status

Implemented in the project and waiting for commit/upload approval.

- User list, search, immediate status/date filters, statistics, and pagination
- Safe user details and account activity
- Suspend and reactivate actions
- Sign out all mobile devices
- Admin-triggered password-reset email and one-time reset page
- Login and protected API suspension checks
- Expo session cleanup with the backend message
- Admin audit records and safe user account events
- Responsive light/dark admin styles
- Backend, frontend, and browser regression tests
- Two-role RBAC with separate user-app and administrator-dashboard sign-in

After pulling the implementation, run the new database migration:

```bash
cd backend
php artisan migrate
```

The role migration converts every existing `is_admin = true` account to the `admin` role and removes its old Expo/mobile tokens.

Password-reset email delivery also requires valid `MAIL_*` settings in `backend/.env`.

## 1. Simple idea

The user management system is like a school attendance book.

- A **user** is a person who created an account in the Expo app.
- The **admin** is the person who looks after those accounts.
- An **active** user can sign in and use the app.
- A **suspended** user is temporarily stopped from using the app.

This project currently has one admin, so it uses a small **Role-Based Access Control (RBAC)** system with two roles:

| Role | Allowed place | Not allowed |
| --- | --- | --- |
| `user` | Expo/mobile app | Admin dashboard |
| `admin` | Admin dashboard | Expo/mobile app |

Both roles stay in the same `users` table. They do not need separate password tables.

## 2. Main goal

Add a **Users** page to the admin dashboard. The admin should be able to:

1. See registered users.
2. Search for a user by name or email.
3. Filter users by account status.
4. Open a user's details page.
5. Suspend a user.
6. Reactivate a suspended user.
7. Send a password-reset link.
8. Sign a user out from every device.
9. See simple user statistics.
10. See safe account activity.

## 3. Admin permissions

| Feature | Admin permission | Easy explanation |
| --- | --- | --- |
| View registered users | Allow | See all registered accounts |
| Search users | Allow | Search by name or email |
| Filter users | Allow | Show All, Active, or Suspended users |
| View user details | Allow | See safe profile and account information |
| Suspend users | Allow | Temporarily stop a user from using the app |
| Reactivate users | Allow | Let a suspended user use the app again |
| Send password-reset links | Allow | Help users create a new password |
| Sign out all devices | Allow | Remove all of the user's active login sessions |
| View registration dates | Allow | See when each account was created |
| View user statistics | Allow | See total, active, suspended, and new user counts |
| View account activity | Limited | See important security events, but not private content |
| Read user passwords | Never | Passwords must remain private |
| Read private AI conversations | Never | Chat questions and answers remain private |
| View login or reset tokens | Never | Secret tokens must remain hidden |

## 4. Admin dashboard pages

Add **Users** to the sidebar:

```text
Overview
Review queue
Articles
News sources
Users
Ask COVID AI
Activity & logs
```

### 4.1 Users list page

Route:

```text
/admin/users
```

Show four small information cards:

| Card | Meaning |
| --- | --- |
| Total users | Every normal user account |
| Active users | Users who can sign in |
| Suspended users | Users who cannot sign in |
| New this month | Users who joined during the current month |

Show a user table:

| User | Email | Status | Joined | Last login | Action |
| --- | --- | --- | --- | --- | --- |
| Aung Aung | aung@example.com | Active | 10 Oct 2026 | 21 Oct 2026 | View |
| Su Su | susu@example.com | Suspended | 5 Oct 2026 | 19 Oct 2026 | View |

Page controls:

- Search box for name or email.
- Status filter: **All**, **Active**, or **Suspended**.
- Join-date filter.
- Pagination so the page does not load every user at once.
- Filters should update immediately without an **Apply filter** button.

### 4.2 User details page

Route example:

```text
/admin/users/25
```

Show:

- Name
- Email
- Account status
- Email verification status
- Registration date
- Last login date
- Last activity date
- Number of AI conversations
- Number of active login sessions
- Suspension reason, when the account is suspended

Show these action buttons:

```text
Suspend user
Reactivate user
Send password-reset link
Sign out all devices
```

Do not add permanent user deletion in the first version. Accidental deletion could break conversation records and other linked data. Safe account deletion or anonymization can be a future feature.

## 5. Database changes

The existing `users` table already stores the user's name, email, password, registration date, email verification date, and admin status.

Add these columns:

| Column | Type | Can be empty? | Purpose | Example |
| --- | --- | --- | --- | --- |
| `account_status` | string | No | Says whether the user can enter | `active` |
| `suspended_at` | timestamp | Yes | Time the account was suspended | `2026-10-21 15:30:00` |
| `suspended_by` | user ID | Yes | Admin who suspended the user | `1` |
| `suspension_reason` | text | Yes | Reason for the suspension | `Repeated misuse` |
| `last_login_at` | timestamp | Yes | Most recent successful login | `2026-10-21 14:10:00` |
| `last_seen_at` | timestamp | Yes | Most recent protected app request | `2026-10-21 15:20:00` |
| `role` | string | No | Controls which part of the system the account can enter | `user` or `admin` |

Use only two account statuses in the first version:

```text
active
suspended
```

Add database indexes for:

- `account_status`
- `created_at`
- `last_login_at`
- Lowercase email searching, when supported by PostgreSQL

## 6. Suspension flow

When the admin presses **Suspend user**:

1. Show a confirmation box.
2. Ask the admin for a short reason.
3. Change the account status to `suspended`.
4. Save the suspension time and admin ID.
5. Delete all of that user's Sanctum login tokens.
6. Record the action in the admin activity log.
7. Prevent the user from signing in again.
8. Reject the user's old sessions if an old token is used.

The Expo app should show:

> Your account has been suspended. Please contact support if you think this is a mistake.

Important rules:

- The admin cannot suspend their own account.
- A suspension reason is required.
- Suspending a user must not delete their profile, chat history, or saved database information.

## 7. Reactivation flow

When the admin presses **Reactivate user**:

1. Show a confirmation box.
2. Change the status to `active`.
3. Clear the suspension time, admin ID, and reason, or keep them in a separate history record.
4. Record the reactivation in the admin activity log.
5. Let the user sign in again.

The user must sign in again because suspension removed their old login sessions.

## 8. Login and API rules

The backend must check account status in two places.

### During login

- Correct password + active account: allow login.
- A `user` can sign in through Expo but cannot sign in at `/admin/login`.
- An `admin` can sign in at `/admin/login` but the Expo login returns a clear “use the admin dashboard” message.
- Changing a user into an admin removes existing mobile tokens.
- Correct password + suspended account: reject login.
- Incorrect password: show the normal incorrect-login message.

### During app use

Every protected API request must check the user again.

This is important because a user may already be signed in when the admin suspends them.

## 9. Password-reset flow

The project already has a password-reset database table. The complete email process still needs to be connected.

Flow:

1. Admin presses **Send password-reset link**.
2. Laravel creates a one-time reset token.
3. Laravel emails a safe link to the user.
4. The link expires after a short time.
5. The user opens the link and creates a new password.
6. Laravel removes the user's old login sessions.
7. Laravel records the completed reset as a safe account event.

The admin never sees the user's old password or new password.

## 10. Sign out all devices

When the admin presses **Sign out all devices**:

1. Show a confirmation box.
2. Delete all Sanctum tokens belonging to that user.
3. Record the action in the admin log.
4. The Expo app asks the user to sign in again on the next request.

This does not suspend the account. The user can immediately sign in again with the correct password.

## 11. Safe activity records

The admin may see these events:

| Event | Example |
| --- | --- |
| Account registered | `Su Su created an account` |
| Successful login | `Su Su signed in` |
| Password reset requested | `A password-reset email was requested` |
| Password changed | `The account password was changed` |
| Sessions removed | `All devices were signed out by Administrator` |
| Account suspended | `Administrator suspended Su Su` |
| Account reactivated | `Administrator reactivated Su Su` |

The log should store:

- Admin ID, when an admin performed the action
- User ID affected by the action
- Action name
- Safe reason or details
- Date and time
- Request IP address
- Browser or device description when useful

Do not record passwords, login tokens, reset tokens, or private chatbot messages.

## 12. Backend routes

Planned admin routes:

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/admin/users` | Show the users list |
| `GET` | `/admin/users/{user}` | Show one user's details |
| `POST` | `/admin/users/{user}/suspend` | Suspend the account |
| `POST` | `/admin/users/{user}/reactivate` | Reactivate the account |
| `POST` | `/admin/users/{user}/password-reset` | Send a reset email |
| `POST` | `/admin/users/{user}/logout-all` | Remove all login sessions |

All routes must require:

- A signed-in administrator
- CSRF protection
- Input validation
- Rate limiting for sensitive actions
- An admin activity record

## 13. Expo app changes

The Expo app needs to understand a suspended-account response.

When the API says the account is suspended:

1. Remove the saved login token from the phone.
2. Return to the sign-in screen.
3. Show the suspension message.
4. Do not erase local theme settings unless necessary.

The current bookmarks and notification preferences are stored on the user's device. The admin cannot see or manage those items until they are moved to PostgreSQL in a future feature.

## 14. Security rules

- Never return password values from an API.
- Never show Sanctum tokens in the admin dashboard.
- Never show password-reset tokens.
- Do not allow an admin to suspend themselves.
- Require a reason for suspension.
- Confirm every sensitive action.
- Rate-limit reset, suspend, reactivate, and logout-all actions.
- Escape user names and emails before showing them in HTML.
- Record all important admin actions.
- Use pagination instead of loading every account.
- Use HTTPS in production.

## 15. Empty, loading, and error states

The admin page should clearly explain what is happening.

| Situation | Message |
| --- | --- |
| Loading | `Loading users…` |
| No accounts | `No registered users yet.` |
| No search match | `No users match this search.` |
| Request failed | `Users could not be loaded. Please retry.` |
| Reset email sent | `Password-reset email sent.` |
| User suspended | `The user was suspended and signed out from all devices.` |
| User reactivated | `The user can sign in again.` |

Buttons should become disabled while an action is running. This prevents accidental double clicks.

## 16. Tests

Test these important cases:

1. A normal user cannot open `/admin/users`.
2. An admin can see the user list.
3. Search finds users by name and email.
4. Status filters work.
5. Pagination works.
6. The admin cannot suspend themselves.
7. Suspending a user removes all their tokens.
8. A suspended user cannot sign in.
9. An already signed-in suspended user cannot use protected APIs.
10. Reactivating a user allows a new login.
11. Password-reset requests are rate-limited.
12. Admin actions appear in Activity & Logs.
13. Passwords and tokens never appear in HTML or JSON.
14. Dark mode stays active across the new admin pages.
15. The pages work on desktop, tablet, and phone widths.

## 17. Implementation phases

### Phase A — Database and account rules

- Add the new user account columns.
- Add model casts and relationships.
- Add active/suspended checks to login and protected APIs.
- Remove sessions when a user is suspended.

### Phase B — Admin pages

- Add the **Users** sidebar link.
- Add user statistics.
- Add the searchable and filterable users table.
- Add the user details page.

### Phase C — Account actions

- Add Suspend.
- Add Reactivate.
- Add Sign out all devices.
- Add confirmations and success/error messages.

### Phase D — Password recovery

- Configure the production email service.
- Add password-reset request and completion flows.
- Add reset email templates.

### Phase E — Activity and safety

- Add safe user activity records.
- Add rate limits.
- Add automated tests.
- Test the Expo suspended-account experience.

## 18. Definition of complete

The first user management version is complete when:

- The admin can list, search, filter, and open users.
- The admin can suspend and reactivate users safely.
- Suspended users are immediately signed out and blocked.
- The admin can remove all user sessions.
- Password-reset emails work.
- Important actions appear in Activity & Logs.
- Passwords, tokens, and private conversations remain hidden.
- Automated tests pass.
- The pages work in light mode, dark mode, and small screens.

