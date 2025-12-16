# Restaurant Shift Management - Visual User Journey

## 🗺️ Complete User Flow Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         DAY 0: DISCOVERY                                 │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                        User visits home.html
                                    │
                        ┌───────────▼───────────┐
                        │   Landing Page        │
                        │   - Value Prop        │
                        │   - Features          │
                        │   - "Sign Up Now" CTA │
                        └───────────┬───────────┘
                                    │
                         Click "Sign Up Now"
                                    │
┌─────────────────────────────────────────────────────────────────────────┐
│                      DAY 0: PLAN SELECTION                               │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                        ┌───────────▼───────────┐
                        │   pricing.html        │
                        │                       │
                        │   Choose Plan:        │
                        │   ○ Starter (₹799/mo) │
                        │   ● Pro (₹1499/mo)    │
                        │   ○ Enterprise        │
                        │                       │
                        │   Billing:            │
                        │   ○ Monthly           │
                        │   ● Yearly (-20%)     │
                        │                       │
                        │   Locations: [3] +/-  │
                        │                       │
                        │   Total: ₹2,317/mo    │
                        └───────────┬───────────┘
                                    │
                         Click "Choose Plan"
                                    │
┌─────────────────────────────────────────────────────────────────────────┐
│                      DAY 0: APPLICATION                                  │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                        ┌───────────▼───────────┐
                        │   checkout.html       │
                        │                       │
                        │   Fill Form:          │
                        │   ✓ Business Info     │
                        │   ✓ Contact Details   │
                        │   ✓ Requirements      │
                        └───────────┬───────────┘
                                    │
                         Click "Submit Application"
                                    │
                        ┌───────────▼───────────┐
                        │  Edge Function:       │
                        │  send-signup-         │
                        │  application          │
                        └───────────┬───────────┘
                                    │
                        ┌───────────▼───────────┐
                        │   Email Sent:         │
                        │   → User (confirm)    │
                        │   → Admin (review)    │
                        └───────────┬───────────┘
                                    │
                        ┌───────────▼───────────┐
                        │   Success Screen      │
                        │   "Application        │
                        │    Submitted!"        │
                        │   Wait 24-48 hours    │
                        └───────────────────────┘
                                    │
                                    │
┌─────────────────────────────────────────────────────────────────────────┐
│                    DAY 1-2: ADMIN REVIEW                                 │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                        ┌───────────▼───────────┐
                        │   Admin Team Reviews  │
                        └───────────┬───────────┘
                                    │
                        ┌───────────▼───────────┐
                        │  Create in Supabase:  │
                        │                       │
                        │  1. tenants table     │
                        │     - name            │
                        │     - status: active  │
                        │     - plan: pro       │
                        └───────────┬───────────┘
                                    │
                        ┌───────────▼───────────┐
                        │  Edge Function:       │
                        │  provision_user       │
                        │                       │
                        │  2. Create Auth User  │
                        │  3. user_tenants map  │
                        │     - role: SUPERADMIN│
                        │  4. Generate temp pwd │
                        └───────────┬───────────┘
                                    │
                        ┌───────────▼───────────┐
                        │   Email User:         │
                        │   → Login credentials │
                        │   → Temp password     │
                        │   → Setup instructions│
                        └───────────────────────┘
                                    │
                                    │
┌─────────────────────────────────────────────────────────────────────────┐
│                    DAY 2-3: FIRST LOGIN                                  │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                        ┌───────────▼───────────┐
                        │   login.html          │
                        │                       │
                        │   Email: [____]       │
                        │   Password: [____]    │
                        │   [Login]             │
                        └───────────┬───────────┘
                                    │
                              Supabase Auth
                                    │
                        ┌───────────▼───────────┐
                        │  Query user_tenants:  │
                        │  SELECT tenant_id,    │
                        │         role,         │
                        │         tenants.*     │
                        └───────────┬───────────┘
                                    │
                        ┌───────────▼───────────┐
                        │  Set Session:         │
                        │  currentTenantId = X  │
                        │  currentRole = SA     │
                        │  currentPlan = pro    │
                        └───────────┬───────────┘
                                    │
                         Auto-redirect based on role
                                    │
              ┌─────────────────────┼─────────────────────┐
              │                     │                     │
    ┌─────────▼─────────┐ ┌────────▼────────┐ ┌─────────▼─────────┐
    │   SUPERADMIN      │ │     ADMIN       │ │  SECTION_MASTER   │
    │   admin.html      │ │   admin.html    │ │   section.html    │
    └───────────────────┘ └─────────────────┘ └───────────────────┘
              │
              │
┌─────────────────────────────────────────────────────────────────────────┐
│                  DAY 3-5: ORGANIZATION SETUP                             │
└─────────────────────────────────────────────────────────────────────────┘
              │
              │ (As SUPERADMIN/ADMIN)
              │
    ┌─────────▼─────────┐
    │   admin.html      │
    │   Tab Dashboard   │
    └─────────┬─────────┘
              │
    ┌─────────▼─────────────────────────────────────────────────┐
    │                                                             │
    │  TAB 1: STORES                                              │
    │  ┌─────────────────────────────────────────────────────┐   │
    │  │ Add Store:                                          │   │
    │  │ Code: BTS-SCO                                       │   │
    │  │ Name: Back to Source - Sector 9                    │   │
    │  │ Address: SCO 12, Sector 9-C, Chandigarh           │   │
    │  │ [Create Store]                                      │   │
    │  └─────────────────────────────────────────────────────┘   │
    │                  ↓ INSERT INTO stores                       │
    └─────────────────────────────────────────────────────────────┘
              │
    ┌─────────▼─────────────────────────────────────────────────┐
    │                                                             │
    │  TAB 2: SECTIONS                                            │
    │  ┌─────────────────────────────────────────────────────┐   │
    │  │ Add Section:                                        │   │
    │  │ Store: BTS-SCO                                      │   │
    │  │ Code: SCO-KITCHEN                                   │   │
    │  │ Name: Kitchen                                       │   │
    │  │ [Create Section]                                    │   │
    │  └─────────────────────────────────────────────────────┘   │
    │                  ↓ INSERT INTO sections                     │
    └─────────────────────────────────────────────────────────────┘
              │
    ┌─────────▼─────────────────────────────────────────────────┐
    │                                                             │
    │  TAB 3: EMPLOYEES                                           │
    │  ┌─────────────────────────────────────────────────────┐   │
    │  │ Add Employee:                                       │   │
    │  │ Code: EMP001                                        │   │
    │  │ Name: Rahul Kumar                                   │   │
    │  │ Email: rahul@backtosource.com                      │   │
    │  │ Store: BTS-SCO                                      │   │
    │  │ Section: Kitchen (SCO-KITCHEN)                      │   │
    │  │ [Create Employee]                                   │   │
    │  └─────────────────────────────────────────────────────┘   │
    │                  ↓ INSERT INTO employees                    │
    └─────────────────────────────────────────────────────────────┘
              │
    ┌─────────▼─────────────────────────────────────────────────┐
    │                                                             │
    │  TAB 4: SECTION MASTERS                                     │
    │  ┌─────────────────────────────────────────────────────┐   │
    │  │ Assign In-Charge:                                   │   │
    │  │ Section: Kitchen (SCO-KITCHEN)                      │   │
    │  │ Employee: Amit Singh (EMP003)                       │   │
    │  │ [Assign Section Master]                             │   │
    │  └─────────────────────────────────────────────────────┘   │
    │                  ↓ INSERT INTO section_masters              │
    │                                                             │
    │  Now Amit can login and manage Kitchen section!             │
    └─────────────────────────────────────────────────────────────┘
              │
    ┌─────────▼─────────────────────────────────────────────────┐
    │                                                             │
    │  TAB 5: SHIFTS                                              │
    │  ┌─────────────────────────────────────────────────────┐   │
    │  │ Create Shift Template:                              │   │
    │  │ Section: Kitchen (SCO-KITCHEN)                      │   │
    │  │ Code: KITCHEN-MORNING                               │   │
    │  │ Name: Morning Shift                                 │   │
    │  │ From: 06:00                                         │   │
    │  │ To: 14:00                                           │   │
    │  │ [Create Shift]                                      │   │
    │  └─────────────────────────────────────────────────────┘   │
    │                  ↓ INSERT INTO shifts                       │
    └─────────────────────────────────────────────────────────────┘
              │
              │ Setup Complete! ✓
              │
┌─────────────────────────────────────────────────────────────────────────┐
│                 ONGOING: DAILY OPERATIONS                                │
└─────────────────────────────────────────────────────────────────────────┘
              │
    ┌─────────▼─────────┐
    │ Amit Singh logs in│
    │ (SECTION_MASTER)  │
    └─────────┬─────────┘
              │
         section.html
              │
    ┌─────────▼─────────────────────────────────────────────────┐
    │                                                             │
    │  Section Selection:                                         │
    │  [Kitchen (SCO-KITCHEN)] ← Only his section                │
    │                                                             │
    │  Week: [Nov 18 - Nov 24, 2025] ▼                           │
    └─────────┬─────────────────────────────────────────────────┘
              │
         Click section → RosterAPI.readSectionRoster()
              │
    ┌─────────▼─────────────────────────────────────────────────┐
    │  Supabase Queries (filtered by tenant_id):                 │
    │                                                             │
    │  1. SELECT * FROM employees                                 │
    │     WHERE section_id = 'SCO-KITCHEN-id'                    │
    │     → Returns: Rahul, Amit, Vishal                         │
    │                                                             │
    │  2. SELECT * FROM shifts                                    │
    │     WHERE section_id = 'SCO-KITCHEN-id'                    │
    │     → Returns: Morning, Evening, Night shifts              │
    │                                                             │
    │  3. SELECT * FROM shift_assignments                         │
    │     WHERE section_id = 'SCO-KITCHEN-id'                    │
    │     AND work_date BETWEEN '2025-11-18' AND '2025-11-24'   │
    │     → Returns: Existing assignments (if any)               │
    └─────────┬─────────────────────────────────────────────────┘
              │
    ┌─────────▼─────────────────────────────────────────────────┐
    │                                                             │
    │  SHIFT PLANNING GRID:                                       │
    │                                                             │
    │  ┌────────────┬─────┬─────┬─────┬─────┬─────┬─────┬─────┐ │
    │  │ Employee   │ Mon │ Tue │ Wed │ Thu │ Fri │ Sat │ Sun │ │
    │  ├────────────┼─────┼─────┼─────┼─────┼─────┼─────┼─────┤ │
    │  │ Rahul      │[🌅] │[🌆] │[   ]│[🌅] │[🌅] │[   ]│[🌅] │ │
    │  │ Amit       │[🌆] │[🌅] │[🌅] │[   ]│[🌆] │[🌅] │[   ]│ │
    │  │ Vishal     │[🌙] │[   ]│[🌆] │[🌆] │[   ]│[🌆] │[🌆] │ │
    │  └────────────┴─────┴─────┴─────┴─────┴─────┴─────┴─────┘ │
    │                                                             │
    │  Shifts: 🌅 Morning | 🌆 Evening | 🌙 Night                 │
    │                                                             │
    │  [Save Shifts]                                              │
    └─────────┬─────────────────────────────────────────────────┘
              │
         Click "Save Shifts"
              │
         RosterAPI.saveSectionRoster()
              │
    ┌─────────▼─────────────────────────────────────────────────┐
    │  Process Assignments:                                       │
    │                                                             │
    │  1. Deduplicate: One shift per (employee, date)            │
    │                                                             │
    │  2. UPSERT to shift_assignments:                           │
    │     ON CONFLICT (tenant_id, section_id,                    │
    │                  employee_id, work_date)                   │
    │     DO UPDATE SET shift_id = EXCLUDED.shift_id            │
    │                                                             │
    │  Data saved:                                                │
    │  ┌───────────┬──────────┬────────────┐                    │
    │  │ Employee  │ Date     │ Shift      │                    │
    │  ├───────────┼──────────┼────────────┤                    │
    │  │ Rahul     │ Nov 18   │ Morning    │                    │
    │  │ Amit      │ Nov 18   │ Evening    │                    │
    │  │ Vishal    │ Nov 18   │ Night      │                    │
    │  │ Amit      │ Nov 19   │ Morning    │                    │
    │  │ Rahul     │ Nov 19   │ Evening    │                    │
    │  │ ...       │ ...      │ ...        │                    │
    │  └───────────┴──────────┴────────────┘                    │
    └─────────┬─────────────────────────────────────────────────┘
              │
    ┌─────────▼─────────────────────────────────────────────────┐
    │  ✅ Success!                                                │
    │  "Shifts saved successfully!"                               │
    │                                                             │
    │  MONTHLY VIEW updated automatically below:                  │
    │                                                             │
    │  November 2025 - Kitchen Section                            │
    │  ┌──────────┬───────────────────────────────────────┐      │
    │  │ Date     │ Coverage                             │      │
    │  ├──────────┼───────────────────────────────────────┤      │
    │  │ Nov 18   │ ✓ Morning, Evening, Night (3/3)      │      │
    │  │ Nov 19   │ ✓ Morning, Evening (2/3)             │      │
    │  │ Nov 20   │ ✓ Morning, Evening (2/3)             │      │
    │  │ ...      │ ...                                  │      │
    │  └──────────┴───────────────────────────────────────┘      │
    └─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│                   REAL-TIME COLLABORATION                                │
└─────────────────────────────────────────────────────────────────────────┘

    Admin adds new employee              Section Master Planning
    ┌──────────────────┐                 ┌──────────────────┐
    │  admin.html      │                 │  section.html    │
    │                  │                 │                  │
    │  [Add Employee]  │                 │  [Planning Grid] │
    └────────┬─────────┘                 └────────┬─────────┘
             │                                     │
             │ INSERT INTO employees               │
             │                                     │
             ▼                                     │
    ┌──────────────────┐                          │
    │  Supabase        │                          │
    │  Realtime        │◄─────────────────────────┘
    │  Broadcast       │         Listening to
    └────────┬─────────┘         postgres_changes
             │                   on employees table
             │
             │ Event: employee added
             │
             ▼
    ┌──────────────────┐
    │  section.html    │
    │  Auto-refresh    │
    │  dropdown!       │
    │  New employee    │
    │  appears ✨      │
    └──────────────────┘
    No page refresh needed!


┌─────────────────────────────────────────────────────────────────────────┐
│                      DATA FLOW SUMMARY                                   │
└─────────────────────────────────────────────────────────────────────────┘

    All operations filtered by tenant_id for data isolation:

    User Login
       ↓
    Supabase Auth validates
       ↓
    Query: SELECT * FROM user_tenants WHERE user_id = ?
       ↓
    Get: tenant_id, role
       ↓
    All subsequent queries:
       WHERE tenant_id = currentTenantId
       ↓
    Data Isolation Guaranteed! ✓

    Tables:
    ┌──────────────────────────────────────────────────────────┐
    │ tenants                   (your restaurant org)          │
    │   ↓                                                      │
    │ user_tenants              (who can access + their role)  │
    │ stores                    (your locations)               │
    │   ↓                                                      │
    │ sections                  (departments in stores)        │
    │   ↓                                                      │
    │ employees                 (staff in sections)            │
    │ section_masters           (who manages which section)    │
    │ shifts                    (shift templates)              │
    │   ↓                                                      │
    │ shift_assignments         (actual roster data)           │
    └──────────────────────────────────────────────────────────┘

    Every arrow = FK relationship with tenant_id filter!
```

## 🔄 Access Control Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                    USER LOGIN DECISION TREE                      │
└─────────────────────────────────────────────────────────────────┘

                        User logs in
                             │
                    ┌────────▼────────┐
                    │ Supabase Auth   │
                    │ validates       │
                    └────────┬────────┘
                             │
                    ┌────────▼────────┐
                    │ Query:          │
                    │ user_tenants    │
                    │ for this user   │
                    └────────┬────────┘
                             │
                ┌────────────┼────────────┐
                │            │            │
         ┌──────▼──────┐ ┌──▼───┐ ┌─────▼──────┐
         │ SUPERADMIN  │ │ ADMIN│ │ SECTION_   │
         │             │ │      │ │ MASTER     │
         └──────┬──────┘ └──┬───┘ └─────┬──────┘
                │           │           │
        ┌───────▼───────────▼───────────▼────────┐
        │ Set global session variables:          │
        │ - currentTenantId                      │
        │ - currentRole                          │
        │ - currentPlan                          │
        └───────┬───────────┬───────────┬────────┘
                │           │           │
        ┌───────▼───────┐ ┌─▼──────┐ ┌─▼────────────┐
        │ Redirect to:  │ │ Same   │ │ Redirect to: │
        │ admin.html    │ │        │ │ section.html │
        └───────────────┘ └────────┘ └──────────────┘

    Access Control for Section Data:
    
    When user tries to access section X:
    
    ┌────────────────────────────────────────┐
    │ verifySectionAccess(section_id)        │
    └────────────────┬───────────────────────┘
                     │
         ┌───────────┴───────────┐
         │                       │
    ┌────▼────┐            ┌─────▼──────┐
    │ ADMIN?  │            │ SECTION_   │
    │ YES     │            │ MASTER?    │
    └────┬────┘            └─────┬──────┘
         │                       │
    ✅ Access                    │
    Granted                      ▼
    (all sections)    ┌──────────────────────┐
                      │ Query section_masters│
                      │ WHERE employee_id =  │
                      │ current_user_emp_id  │
                      │ AND section_id = X   │
                      └──────────┬───────────┘
                                 │
                      ┌──────────┴───────────┐
                      │                      │
                 ┌────▼────┐           ┌─────▼─────┐
                 │ Found?  │           │ Not Found?│
                 │ YES     │           │ NO        │
                 └────┬────┘           └─────┬─────┘
                      │                      │
                 ✅ Access              ❌ Access
                 Granted                Denied
```

## 📊 System Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                     FRONTEND (CLIENT-SIDE)                       │
└─────────────────────────────────────────────────────────────────┘

    ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐
    │ home.html│  │login.html│  │admin.html│  │section   │
    │          │  │          │  │          │  │.html     │
    └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬─────┘
         │             │             │             │
         └─────────────┴─────────────┴─────────────┘
                       │
                  ┌────▼─────┐
                  │  app.js  │ (Shared JavaScript)
                  └────┬─────┘
                       │
                       │ import { createClient }
                       │
┌──────────────────────▼──────────────────────────────────────────┐
│                     SUPABASE (BACKEND)                           │
└──────────────────────────────────────────────────────────────────┘

    ┌────────────────────────────────────────────────────────┐
    │             Supabase Client (sb)                       │
    │  const sb = createClient(URL, ANON_KEY)                │
    └────┬─────────────┬──────────────┬──────────────────────┘
         │             │              │
    ┌────▼─────┐  ┌───▼──────┐  ┌────▼─────────┐
    │ Auth     │  │ Database │  │ Realtime     │
    │ JWT      │  │ Postgres │  │ WebSocket    │
    └──────────┘  └────┬─────┘  └──────────────┘
                       │
         ┌─────────────┼─────────────┐
         │             │             │
    ┌────▼──┐     ┌────▼──┐     ┌───▼────┐
    │tenants│     │stores │     │sections│
    └───────┘     └───────┘     └────────┘
         │             │             │
    ┌────▼────────┐    │        ┌────▼─────┐
    │user_tenants │    │        │employees │
    └─────────────┘    │        └──────────┘
                       │             │
                  ┌────▼─────┐  ┌────▼────────────┐
                  │ shifts   │  │section_masters  │
                  └──────────┘  └─────────────────┘
                       │
                  ┌────▼────────────┐
                  │shift_assignments│
                  └─────────────────┘

    ┌────────────────────────────────────────────────────────┐
    │             Edge Functions (Serverless)                │
    │  - send-signup-application                             │
    │  - provision_user                                      │
    │  - provision_reporting_manager                         │
    └────────────────────────────────────────────────────────┘
```

This visual guide complements the detailed workflow document!
