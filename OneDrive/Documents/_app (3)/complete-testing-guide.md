# Complete Testing Guide - Restaurant Shift Management App

## 🎯 Overview

This guide will walk you through creating test data and testing the complete user workflow from signup to daily operations.

---

## 📋 Prerequisites

Before starting, ensure you have:
- [ ] Access to Supabase Dashboard (https://app.supabase.com)
- [ ] Your project URL and anon key in app.js
- [ ] Your app deployed/running locally
- [ ] SQL Editor access in Supabase

---

## 🗄️ STEP 1: Set Up Test Data in Supabase

### 1.1 Create Test Tenant (Restaurant Organization)

Open Supabase → SQL Editor → New Query

```sql
-- Create a test restaurant organization
INSERT INTO tenants (id, name, status, plan, created_at, updated_at)
VALUES (
  'a1111111-1111-1111-1111-111111111111',  -- Fixed UUID for testing
  'Test Restaurant Chain',
  'active',
  'pro',  -- or 'basic'
  NOW(),
  NOW()
)
ON CONFLICT (id) DO UPDATE 
SET name = EXCLUDED.name,
    status = EXCLUDED.status,
    plan = EXCLUDED.plan,
    updated_at = NOW();

-- Verify tenant created
SELECT * FROM tenants WHERE name = 'Test Restaurant Chain';
```

**Expected Output:**
```
id: a1111111-1111-1111-1111-111111111111
name: Test Restaurant Chain
status: active
plan: pro
```

---

### 1.2 Create Test Users in Supabase Auth

**Option A: Using Supabase Dashboard**

1. Go to Authentication → Users
2. Click "Add user" → "Create new user"
3. Create three test users:

**SUPERADMIN User:**
```
Email: superadmin@testrestaurant.com
Password: TestPass123!
Auto Confirm User: ✓ YES
```

**ADMIN User:**
```
Email: admin@testrestaurant.com
Password: TestPass123!
Auto Confirm User: ✓ YES
```

**SECTION_MASTER User:**
```
Email: sectionmaster@testrestaurant.com
Password: TestPass123!
Auto Confirm User: ✓ YES
```

**Option B: Using SQL (Alternative)**

```sql
-- Note: This requires admin privileges
-- Usually done via Dashboard is easier
```

---

### 1.3 Map Users to Tenant with Roles

```sql
-- Get the user IDs from Supabase Auth
-- Go to Authentication → Users and copy the UUID for each user

-- Map SUPERADMIN
INSERT INTO user_tenants (user_id, tenant_id, role, created_at)
VALUES (
  'YOUR-SUPERADMIN-USER-UUID',  -- Replace with actual UUID from Auth
  'a1111111-1111-1111-1111-111111111111',
  'SUPERADMIN',
  NOW()
)
ON CONFLICT (user_id, tenant_id) DO UPDATE 
SET role = EXCLUDED.role;

-- Map ADMIN
INSERT INTO user_tenants (user_id, tenant_id, role, created_at)
VALUES (
  'YOUR-ADMIN-USER-UUID',  -- Replace with actual UUID from Auth
  'a1111111-1111-1111-1111-111111111111',
  'ADMIN',
  NOW()
)
ON CONFLICT (user_id, tenant_id) DO UPDATE 
SET role = EXCLUDED.role;

-- Map SECTION_MASTER (we'll connect to employee later)
INSERT INTO user_tenants (user_id, tenant_id, role, created_at)
VALUES (
  'YOUR-SECTIONMASTER-USER-UUID',  -- Replace with actual UUID from Auth
  'a1111111-1111-1111-1111-111111111111',
  'SECTION_MASTER',
  NOW()
)
ON CONFLICT (user_id, tenant_id) DO UPDATE 
SET role = EXCLUDED.role;

-- Verify mappings
SELECT ut.*, t.name as tenant_name 
FROM user_tenants ut
JOIN tenants t ON ut.tenant_id = t.id;
```

**Expected Output:**
```
3 rows showing:
- SUPERADMIN mapped to Test Restaurant Chain
- ADMIN mapped to Test Restaurant Chain
- SECTION_MASTER mapped to Test Restaurant Chain
```

---

### 1.4 Create Test Stores

```sql
-- Create 2 test stores
INSERT INTO stores (id, tenant_id, store_code, store_name, store_address, is_active, created_at, updated_at)
VALUES 
(
  'b1111111-1111-1111-1111-111111111111',
  'a1111111-1111-1111-1111-111111111111',
  'TEST-001',
  'Test Store - Downtown',
  '123 Main Street, Downtown, Test City, 12345',
  true,
  NOW(),
  NOW()
),
(
  'b2222222-2222-2222-2222-222222222222',
  'a1111111-1111-1111-1111-111111111111',
  'TEST-002',
  'Test Store - Uptown',
  '456 Oak Avenue, Uptown, Test City, 67890',
  true,
  NOW(),
  NOW()
)
ON CONFLICT (id) DO UPDATE 
SET store_name = EXCLUDED.store_name,
    store_address = EXCLUDED.store_address,
    is_active = EXCLUDED.is_active,
    updated_at = NOW();

-- Verify stores created
SELECT * FROM stores WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111';
```

**Expected Output:**
```
2 stores for Test Restaurant Chain
```

---

### 1.5 Create Test Sections

```sql
-- Create sections for both stores
INSERT INTO sections (id, tenant_id, store_id, section_code, section_name, is_active, created_at, updated_at)
VALUES 
-- Store 1 sections
(
  'c1111111-1111-1111-1111-111111111111',
  'a1111111-1111-1111-1111-111111111111',
  'b1111111-1111-1111-1111-111111111111',
  'DT-KITCHEN',
  'Kitchen',
  true,
  NOW(),
  NOW()
),
(
  'c2222222-2222-2222-2222-222222222222',
  'a1111111-1111-1111-1111-111111111111',
  'b1111111-1111-1111-1111-111111111111',
  'DT-COUNTER',
  'Front Counter',
  true,
  NOW(),
  NOW()
),
-- Store 2 sections
(
  'c3333333-3333-3333-3333-333333333333',
  'a1111111-1111-1111-1111-111111111111',
  'b2222222-2222-2222-2222-222222222222',
  'UT-KITCHEN',
  'Kitchen',
  true,
  NOW(),
  NOW()
)
ON CONFLICT (id) DO UPDATE 
SET section_name = EXCLUDED.section_name,
    is_active = EXCLUDED.is_active,
    updated_at = NOW();

-- Verify sections created
SELECT s.*, st.store_name 
FROM sections s
JOIN stores st ON s.store_id = st.id
WHERE s.tenant_id = 'a1111111-1111-1111-1111-111111111111';
```

**Expected Output:**
```
3 sections:
- DT-KITCHEN (Downtown - Kitchen)
- DT-COUNTER (Downtown - Front Counter)
- UT-KITCHEN (Uptown - Kitchen)
```

---

### 1.6 Create Test Employees

```sql
-- Create test employees
INSERT INTO employees (id, tenant_id, store_id, section_id, employee_code, full_name, email, status, created_at, updated_at)
VALUES 
-- Kitchen staff for Downtown
(
  'd1111111-1111-1111-1111-111111111111',
  'a1111111-1111-1111-1111-111111111111',
  'b1111111-1111-1111-1111-111111111111',
  'c1111111-1111-1111-1111-111111111111',
  'EMP001',
  'Rahul Kumar',
  'rahul@testrestaurant.com',
  'active',
  NOW(),
  NOW()
),
(
  'd2222222-2222-2222-2222-222222222222',
  'a1111111-1111-1111-1111-111111111111',
  'b1111111-1111-1111-1111-111111111111',
  'c1111111-1111-1111-1111-111111111111',
  'EMP002',
  'Amit Singh',
  'sectionmaster@testrestaurant.com',  -- Same as Section Master user!
  'active',
  NOW(),
  NOW()
),
(
  'd3333333-3333-3333-3333-333333333333',
  'a1111111-1111-1111-1111-111111111111',
  'b1111111-1111-1111-1111-111111111111',
  'c1111111-1111-1111-1111-111111111111',
  'EMP003',
  'Vishal Gupta',
  'vishal@testrestaurant.com',
  'active',
  NOW(),
  NOW()
),
-- Counter staff for Downtown
(
  'd4444444-4444-4444-4444-444444444444',
  'a1111111-1111-1111-1111-111111111111',
  'b1111111-1111-1111-1111-111111111111',
  'c2222222-2222-2222-2222-222222222222',
  'EMP004',
  'Priya Sharma',
  'priya@testrestaurant.com',
  'active',
  NOW(),
  NOW()
),
-- Kitchen staff for Uptown
(
  'd5555555-5555-5555-5555-555555555555',
  'a1111111-1111-1111-1111-111111111111',
  'b2222222-2222-2222-2222-222222222222',
  'c3333333-3333-3333-3333-333333333333',
  'EMP005',
  'Neha Patel',
  'neha@testrestaurant.com',
  'active',
  NOW(),
  NOW()
)
ON CONFLICT (id) DO UPDATE 
SET full_name = EXCLUDED.full_name,
    email = EXCLUDED.email,
    status = EXCLUDED.status,
    updated_at = NOW();

-- Verify employees created
SELECT e.*, s.section_name, st.store_name
FROM employees e
JOIN sections s ON e.section_id = s.id
JOIN stores st ON e.store_id = st.id
WHERE e.tenant_id = 'a1111111-1111-1111-1111-111111111111'
ORDER BY e.employee_code;
```

**Expected Output:**
```
5 employees across 2 stores and 3 sections
Note: Amit Singh has email matching Section Master user
```

---

### 1.7 Assign Section Master

```sql
-- Assign Amit Singh as Section Master for Downtown Kitchen
INSERT INTO section_masters (tenant_id, employee_id, section_id, created_at)
VALUES (
  'a1111111-1111-1111-1111-111111111111',
  'd2222222-2222-2222-2222-222222222222',  -- Amit Singh
  'c1111111-1111-1111-1111-111111111111',  -- DT-KITCHEN
  NOW()
)
ON CONFLICT (tenant_id, employee_id, section_id) DO NOTHING;

-- Verify section master assignment
SELECT sm.*, e.full_name, e.email, s.section_name
FROM section_masters sm
JOIN employees e ON sm.employee_id = e.id
JOIN sections s ON sm.section_id = s.id
WHERE sm.tenant_id = 'a1111111-1111-1111-1111-111111111111';
```

**Expected Output:**
```
Amit Singh assigned to Kitchen (DT-KITCHEN)
```

---

### 1.8 Create Shift Templates

```sql
-- Create shift templates for Kitchen section
INSERT INTO shifts (id, tenant_id, section_id, store_id, shift_code, shift_name, category, from_time, to_time, is_active, created_at, updated_at)
VALUES 
(
  'e1111111-1111-1111-1111-111111111111',
  'a1111111-1111-1111-1111-111111111111',
  'c1111111-1111-1111-1111-111111111111',  -- DT-KITCHEN
  'b1111111-1111-1111-1111-111111111111',
  'KITCHEN-MORNING',
  'Morning Shift',
  'REGULAR',
  '06:00:00',
  '14:00:00',
  true,
  NOW(),
  NOW()
),
(
  'e2222222-2222-2222-2222-222222222222',
  'a1111111-1111-1111-1111-111111111111',
  'c1111111-1111-1111-1111-111111111111',  -- DT-KITCHEN
  'b1111111-1111-1111-1111-111111111111',
  'KITCHEN-EVENING',
  'Evening Shift',
  'REGULAR',
  '14:00:00',
  '22:00:00',
  true,
  NOW(),
  NOW()
),
(
  'e3333333-3333-3333-3333-333333333333',
  'a1111111-1111-1111-1111-111111111111',
  'c1111111-1111-1111-1111-111111111111',  -- DT-KITCHEN
  'b1111111-1111-1111-1111-111111111111',
  'KITCHEN-NIGHT',
  'Night Prep',
  'NIGHT',
  '22:00:00',
  '02:00:00',
  true,
  NOW(),
  NOW()
),
-- Counter shifts
(
  'e4444444-4444-4444-4444-444444444444',
  'a1111111-1111-1111-1111-111111111111',
  'c2222222-2222-2222-2222-222222222222',  -- DT-COUNTER
  'b1111111-1111-1111-1111-111111111111',
  'COUNTER-DAY',
  'Day Shift',
  'REGULAR',
  '09:00:00',
  '17:00:00',
  true,
  NOW(),
  NOW()
),
(
  'e5555555-5555-5555-5555-555555555555',
  'a1111111-1111-1111-1111-111111111111',
  'c2222222-2222-2222-2222-222222222222',  -- DT-COUNTER
  'b1111111-1111-1111-1111-111111111111',
  'COUNTER-EVENING',
  'Evening Shift',
  'REGULAR',
  '17:00:00',
  '01:00:00',
  true,
  NOW(),
  NOW()
)
ON CONFLICT (id) DO UPDATE 
SET shift_name = EXCLUDED.shift_name,
    from_time = EXCLUDED.from_time,
    to_time = EXCLUDED.to_time,
    is_active = EXCLUDED.is_active,
    updated_at = NOW();

-- Verify shifts created
SELECT sh.*, s.section_name
FROM shifts sh
JOIN sections s ON sh.section_id = s.id
WHERE sh.tenant_id = 'a1111111-1111-1111-1111-111111111111'
ORDER BY s.section_name, sh.from_time;
```

**Expected Output:**
```
5 shifts:
- Kitchen: Morning (06:00-14:00)
- Kitchen: Evening (14:00-22:00)
- Kitchen: Night (22:00-02:00)
- Counter: Day (09:00-17:00)
- Counter: Evening (17:00-01:00)
```

---

### 1.9 Verify Complete Setup

```sql
-- Complete verification query
SELECT 
  t.name as tenant,
  t.plan,
  (SELECT COUNT(*) FROM stores WHERE tenant_id = t.id) as stores_count,
  (SELECT COUNT(*) FROM sections WHERE tenant_id = t.id) as sections_count,
  (SELECT COUNT(*) FROM employees WHERE tenant_id = t.id) as employees_count,
  (SELECT COUNT(*) FROM shifts WHERE tenant_id = t.id) as shifts_count,
  (SELECT COUNT(*) FROM section_masters WHERE tenant_id = t.id) as section_masters_count,
  (SELECT COUNT(*) FROM user_tenants WHERE tenant_id = t.id) as users_count
FROM tenants t
WHERE t.id = 'a1111111-1111-1111-1111-111111111111';
```

**Expected Output:**
```
tenant: Test Restaurant Chain
plan: pro
stores_count: 2
sections_count: 3
employees_count: 5
shifts_count: 5
section_masters_count: 1
users_count: 3
```

---

## 🧪 STEP 2: Manual Testing - Complete Workflow

### 2.1 Test SUPERADMIN Login & Access

**Test Steps:**

1. **Open your app** (e.g., http://localhost:8000 or your deployed URL)

2. **Navigate to login page**
   - Go to `login.html`

3. **Login as SUPERADMIN**
   ```
   Email: superadmin@testrestaurant.com
   Password: TestPass123!
   Click "Log in"
   ```

4. **Verify auto-redirect**
   - ✅ Should redirect to `admin.html`
   - ✅ Should see admin dashboard
   - ✅ Auth chip shows: superadmin@testrestaurant.com

5. **Check console (F12)**
   ```javascript
   window.currentTenantId 
   // Should output: "a1111111-1111-1111-1111-111111111111"
   
   window.currentRole
   // Should output: "SUPERADMIN"
   
   window.currentTenantPlan
   // Should output: "pro"
   ```

6. **Test all tabs accessible**
   - [ ] Stores tab - Should see 2 stores
   - [ ] Sections tab - Should see 3 sections
   - [ ] Employees tab - Should see 5 employees
   - [ ] Section Masters tab - Should see 1 assignment
   - [ ] Shifts tab - Should see 5 shifts
   - [ ] Admin Users tab - Should be visible (SUPERADMIN only)

**Expected Result:** ✅ Full access to all features

---

### 2.2 Test ADMIN Login & Access

**Test Steps:**

1. **Logout** (click "Log out" button)

2. **Login as ADMIN**
   ```
   Email: admin@testrestaurant.com
   Password: TestPass123!
   Click "Log in"
   ```

3. **Verify access**
   - ✅ Should redirect to `admin.html`
   - ✅ All tabs visible EXCEPT "Admin Users" tab
   - ✅ Can view all stores, sections, employees
   - ✅ Can create/edit data

4. **Check console**
   ```javascript
   window.currentRole
   // Should output: "ADMIN"
   ```

**Expected Result:** ✅ Admin access (cannot create other admins)

---

### 2.3 Test SECTION_MASTER Login & Access

**Test Steps:**

1. **Logout**

2. **Login as SECTION_MASTER**
   ```
   Email: sectionmaster@testrestaurant.com
   Password: TestPass123!
   Click "Log in"
   ```

3. **Verify auto-redirect**
   - ✅ Should redirect to `section.html` (NOT admin.html)
   - ✅ Auth chip shows: sectionmaster@testrestaurant.com

4. **Check section dropdown**
   - ✅ Should ONLY see "Kitchen (DT-KITCHEN)"
   - ✅ Should NOT see DT-COUNTER or UT-KITCHEN
   - ✅ This verifies section access control!

5. **Check console**
   ```javascript
   window.currentRole
   // Should output: "SECTION_MASTER"
   ```

6. **Try accessing admin.html manually**
   - Navigate to `admin.html` in browser
   - ✅ Should be hidden or redirect back to section.html
   - ✅ Verifies role-based UI control

**Expected Result:** ✅ Limited access to only assigned section

---

### 2.4 Test Shift Planning (Section Master)

**Continuing as Section Master:**

1. **Select section**
   ```
   Dropdown: Kitchen (DT-KITCHEN)
   ```

2. **Select current week**
   ```
   Find current week in "Week" dropdown
   Or select next Monday's week
   ```

3. **Wait for grid to load**
   - ✅ Should see 3 employees (Rahul, Amit, Vishal)
   - ✅ Should see 7 columns (Mon-Sun)
   - ✅ Should see shift options in cells

4. **Plan Monday's shifts**
   ```
   Click cell: Rahul Kumar × Monday
   Select: Morning Shift (06:00-14:00)
   
   Click cell: Amit Singh × Monday
   Select: Evening Shift (14:00-22:00)
   
   Click cell: Vishal Gupta × Monday
   Select: Night Prep (22:00-02:00)
   ```

5. **Plan Tuesday's shifts**
   ```
   Rahul Kumar × Tuesday → Evening Shift
   Amit Singh × Tuesday → Morning Shift
   Vishal Gupta × Tuesday → Leave blank (OFF day)
   ```

6. **Save shifts**
   ```
   Click "Save Shifts" button
   ```

7. **Verify save**
   - ✅ Should see success message
   - ✅ Check browser console for confirmation
   - ✅ Grid should retain selections

8. **Check database**
   ```sql
   SELECT 
     e.full_name,
     sa.work_date,
     sh.shift_name,
     sh.from_time,
     sh.to_time
   FROM shift_assignments sa
   JOIN employees e ON sa.employee_id = e.id
   JOIN shifts sh ON sa.shift_id = sh.id
   WHERE sa.tenant_id = 'a1111111-1111-1111-1111-111111111111'
     AND sa.section_id = 'c1111111-1111-1111-1111-111111111111'
   ORDER BY sa.work_date, sh.from_time;
   ```
   
   **Expected Output:**
   ```
   Monday:
   - Rahul Kumar, Morning Shift (06:00-14:00)
   - Amit Singh, Evening Shift (14:00-22:00)
   - Vishal Gupta, Night Prep (22:00-02:00)
   
   Tuesday:
   - Amit Singh, Morning Shift (06:00-14:00)
   - Rahul Kumar, Evening Shift (14:00-22:00)
   ```

**Expected Result:** ✅ Shifts saved and retrievable

---

### 2.5 Test Modification of Existing Shifts

**Test Steps:**

1. **Stay logged in as Section Master**

2. **Keep same week selected**
   - Grid should still show Monday & Tuesday assignments

3. **Modify Monday**
   ```
   Click cell: Rahul Kumar × Monday
   Change from: Morning Shift
   To: Evening Shift
   
   Click cell: Amit Singh × Monday
   Change from: Evening Shift
   To: Morning Shift
   
   (Swap their shifts)
   ```

4. **Save shifts again**
   ```
   Click "Save Shifts"
   ```

5. **Verify in database**
   ```sql
   SELECT 
     e.full_name,
     sa.work_date,
     sh.shift_name
   FROM shift_assignments sa
   JOIN employees e ON sa.employee_id = e.id
   JOIN shifts sh ON sa.shift_id = sh.id
   WHERE sa.tenant_id = 'a1111111-1111-1111-1111-111111111111'
     AND sa.work_date = (SELECT CURRENT_DATE + (1 - EXTRACT(DOW FROM CURRENT_DATE))::int)  -- This Monday
   ORDER BY sh.from_time;
   ```
   
   **Expected Output:**
   ```
   Monday (updated):
   - Amit Singh, Morning Shift
   - Rahul Kumar, Evening Shift
   - Vishal Gupta, Night Prep
   ```

**Expected Result:** ✅ UPSERT working correctly (updates existing assignments)

---

### 2.6 Test Monthly View

**Test Steps:**

1. **Stay on section.html as Section Master**

2. **Scroll down** to "Saved Shifts — Monthly" section

3. **Select current month** in Month dropdown

4. **Verify monthly calendar**
   - ✅ Should see all dates of the month
   - ✅ Should show assignments for Monday & Tuesday
   - ✅ Should show employee names and shift names
   - ✅ Other days should be empty (not yet planned)

**Expected Result:** ✅ Monthly aggregation works

---

### 2.7 Test Real-Time Sync

**This requires 2 browser windows/tabs:**

**Window 1 (Section Master):**
1. Stay logged in as sectionmaster@testrestaurant.com
2. Stay on section.html

**Window 2 (Admin):**
1. Open new private/incognito window
2. Login as admin@testrestaurant.com
3. Go to admin.html → Employees tab

**Test Scenario: Admin adds new employee**

**In Window 2 (Admin):**
```
1. Click Employees tab
2. Fill form:
   - Employee Code: EMP006
   - Full Name: Rajesh Malhotra
   - Email: rajesh@testrestaurant.com
   - Store: Test Store - Downtown
   - Section: Kitchen
   - Status: Active
3. Click "Create Employee"
```

**In Window 1 (Section Master):**
```
1. Wait 2-3 seconds
2. Refresh the shift planning grid (select section again)
3. Check if Rajesh Malhotra appears in employee list
```

**Expected Result:** ✅ New employee appears without page refresh (real-time sync)

**Note:** If real-time doesn't work immediately, check:
- Supabase Realtime is enabled for tables
- No console errors in browser
- Proper channel subscription in app.js

---

### 2.8 Test Access Control (Security)

**Test: Section Master tries to access another section**

1. **Login as Section Master**
   ```
   Email: sectionmaster@testrestaurant.com
   ```

2. **Try to manually access Counter section**
   - Open browser console (F12)
   - Try to call the API directly:
   ```javascript
   await RosterAPI.readSectionRoster({
     section_id: 'c2222222-2222-2222-2222-222222222222',  // DT-COUNTER
     week_start: '2025-01-06'
   })
   ```

3. **Expected behavior:**
   - ✅ Should return empty arrays or access denied
   - ✅ verifySectionAccess() should return false
   - ✅ Console should show "Unauthorized access attempt"

**Test: Section Master tries to save to another section**

```javascript
await RosterAPI.saveSectionRoster({
  section_id: 'c2222222-2222-2222-2222-222222222222',  // DT-COUNTER (not assigned)
  week_start: '2025-01-06',
  assignments: [
    {
      employee_id: 'd4444444-4444-4444-4444-444444444444',
      shift_id: 'e4444444-4444-4444-4444-444444444444',
      work_date: '2025-01-06'
    }
  ]
})
```

**Expected Result:** 
- ✅ Should throw error: "You don't have permission to modify this section"
- ✅ No data saved to database

---

### 2.9 Test Multi-Tenancy Isolation

**This requires creating a second tenant:**

```sql
-- Create second tenant
INSERT INTO tenants (id, name, status, plan)
VALUES (
  'a2222222-2222-2222-2222-222222222222',
  'Different Restaurant Chain',
  'active',
  'basic'
);

-- Create user for second tenant (using Supabase Dashboard)
-- Email: other@differentrestaurant.com
-- Then map to second tenant:

INSERT INTO user_tenants (user_id, tenant_id, role)
VALUES (
  'OTHER-USER-UUID',  -- From Auth
  'a2222222-2222-2222-2222-222222222222',
  'ADMIN'
);
```

**Test Steps:**

1. **Login as different tenant user**
   ```
   Email: other@differentrestaurant.com
   Password: TestPass123!
   ```

2. **Check what they see**
   - ✅ Should see NO stores (different tenant)
   - ✅ Should see NO sections
   - ✅ Should see NO employees
   - ✅ Completely isolated from Test Restaurant Chain

3. **Verify in console**
   ```javascript
   window.currentTenantId
   // Should be: "a2222222-2222-2222-2222-222222222222"
   // NOT the first tenant's ID
   ```

**Expected Result:** ✅ Complete data isolation between tenants

---

## 🎯 STEP 3: Advanced Testing Scenarios

### 3.1 Test Admin Creating New Admin

**As SUPERADMIN:**

1. Login as superadmin@testrestaurant.com
2. Go to admin.html → Admin Users tab
3. Fill form:
   ```
   Email: newadmin@testrestaurant.com
   Full Name: New Admin User
   Role: ADMIN
   ```
4. Click "Create Admin User"
5. ✅ Should see temporary password displayed
6. ✅ Check database:
   ```sql
   SELECT * FROM user_tenants 
   WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111'
   ORDER BY created_at DESC LIMIT 1;
   ```

**Expected:** New user_tenant mapping created

**As ADMIN (not SUPERADMIN):**

1. Logout
2. Login as admin@testrestaurant.com
3. Go to admin.html
4. ✅ Admin Users tab should NOT be visible
5. If you manually try the form, should get error: "Only SUPERADMIN can create admins"

**Expected Result:** ✅ Role hierarchy enforced

---

### 3.2 Test Removing Shift Assignment

1. **Login as Section Master**
2. **Load week with existing assignments**
3. **Click on a cell with an assignment**
4. **Select blank/empty option** (or clear the cell)
5. **Save shifts**
6. **Verify in database:**
   ```sql
   -- The assignment for that employee+date should be deleted OR
   -- shift_id should be NULL
   SELECT * FROM shift_assignments
   WHERE employee_id = 'd1111111-1111-1111-1111-111111111111'
     AND work_date = 'YYYY-MM-DD';  -- The date you cleared
   ```

**Expected:** Assignment removed or set to NULL

---

### 3.3 Test Employee Deactivation

**As Admin:**

1. Go to admin.html → Employees tab
2. Find an employee (e.g., Vishal Gupta)
3. Edit employee
4. Change Status to "Inactive"
5. Save

**As Section Master:**

1. Go to section.html
2. Load shift planning grid
3. ✅ Vishal should NOT appear in the grid
4. ✅ Existing assignments remain in database but employee can't be assigned new shifts

**Expected Result:** ✅ Inactive employees hidden from active planning

---

### 3.4 Test Week Navigation

1. **As Section Master on section.html**
2. **Select different weeks:**
   ```
   Week 1: Current week → Plan some shifts
   Week 2: Next week → Plan different shifts
   Week 3: Previous week → Check if empty (not planned yet)
   ```
3. **Switch back to Week 1**
   - ✅ Should load the shifts you saved earlier
   - ✅ Data persists correctly

**Expected Result:** ✅ Week-based data isolation works

---

### 3.5 Stress Test - Full Month Planning

**Goal:** Plan all shifts for an entire month

1. **Login as Section Master**
2. **Select section and month**
3. **Plan week 1** (all 7 days, all employees) → Save
4. **Plan week 2** (all 7 days, all employees) → Save
5. **Plan week 3** (all 7 days, all employees) → Save
6. **Plan week 4** (all 7 days, all employees) → Save
7. **Check monthly view**
   - ✅ Should show complete coverage for the month
   - ✅ All dates should have assignments

8. **Verify database:**
   ```sql
   SELECT 
     DATE_TRUNC('month', work_date) as month,
     COUNT(*) as total_assignments,
     COUNT(DISTINCT work_date) as days_covered,
     COUNT(DISTINCT employee_id) as employees_involved
   FROM shift_assignments
   WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111'
     AND section_id = 'c1111111-1111-1111-1111-111111111111'
     AND work_date >= DATE_TRUNC('month', CURRENT_DATE)
     AND work_date < DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '1 month'
   GROUP BY DATE_TRUNC('month', work_date);
   ```

**Expected Result:** ✅ System handles full month planning without issues

---

## 📊 STEP 4: Verification Queries

### 4.1 Check All Assignments for a Week

```sql
SELECT 
  TO_CHAR(sa.work_date, 'Day') as day_name,
  sa.work_date,
  e.full_name as employee,
  sh.shift_name as shift,
  sh.from_time || ' - ' || sh.to_time as hours,
  s.section_name
FROM shift_assignments sa
JOIN employees e ON sa.employee_id = e.id
JOIN shifts sh ON sa.shift_id = sh.id
JOIN sections s ON sa.section_id = s.id
WHERE sa.tenant_id = 'a1111111-1111-1111-1111-111111111111'
  AND sa.work_date >= '2025-01-06'  -- Monday
  AND sa.work_date <= '2025-01-12'  -- Sunday
ORDER BY sa.work_date, sh.from_time;
```

---

### 4.2 Check Coverage Report

```sql
-- How many shifts per day per section
SELECT 
  s.section_name,
  sa.work_date,
  COUNT(*) as shifts_assigned,
  STRING_AGG(DISTINCT e.full_name, ', ') as employees
FROM shift_assignments sa
JOIN sections s ON sa.section_id = s.id
JOIN employees e ON sa.employee_id = e.id
WHERE sa.tenant_id = 'a1111111-1111-1111-1111-111111111111'
  AND sa.work_date >= CURRENT_DATE
  AND sa.work_date < CURRENT_DATE + INTERVAL '7 days'
GROUP BY s.section_name, sa.work_date
ORDER BY sa.work_date, s.section_name;
```

---

### 4.3 Check Employee Workload

```sql
-- How many shifts assigned to each employee this month
SELECT 
  e.full_name,
  e.employee_code,
  s.section_name,
  COUNT(*) as shifts_this_month,
  STRING_AGG(DISTINCT sh.shift_name, ', ') as shift_types
FROM shift_assignments sa
JOIN employees e ON sa.employee_id = e.id
JOIN sections s ON sa.section_id = s.id
JOIN shifts sh ON sa.shift_id = sh.id
WHERE sa.tenant_id = 'a1111111-1111-1111-1111-111111111111'
  AND sa.work_date >= DATE_TRUNC('month', CURRENT_DATE)
  AND sa.work_date < DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '1 month'
GROUP BY e.full_name, e.employee_code, s.section_name
ORDER BY shifts_this_month DESC;
```

---

## ✅ Test Completion Checklist

### Authentication & Authorization
- [ ] SUPERADMIN login works
- [ ] ADMIN login works
- [ ] SECTION_MASTER login works
- [ ] Auto-redirect based on role works
- [ ] Role stored in session correctly
- [ ] Logout works properly

### Multi-Tenancy
- [ ] Tenant data isolated
- [ ] Users see only their tenant's data
- [ ] Different tenants completely separated
- [ ] Tenant switching not possible (one user = one tenant)

### Admin Features
- [ ] Can create stores
- [ ] Can create sections
- [ ] Can create employees
- [ ] Can assign section masters
- [ ] Can create shift templates
- [ ] SUPERADMIN can create admins
- [ ] ADMIN cannot create admins

### Section Master Features
- [ ] Can see only assigned sections
- [ ] Can load employee list for section
- [ ] Can see shift templates
- [ ] Can plan weekly shifts
- [ ] Can modify existing shifts
- [ ] Can remove assignments
- [ ] Cannot access other sections
- [ ] Monthly view shows correctly

### Data Persistence
- [ ] Shifts save to database
- [ ] Shifts load from database
- [ ] Updates work (UPSERT)
- [ ] Data survives logout/login
- [ ] Week navigation works
- [ ] Month navigation works

### Real-Time Features
- [ ] New employees appear without refresh
- [ ] New sections appear without refresh
- [ ] New shifts appear without refresh
- [ ] Changes sync across tabs/windows

### Security
- [ ] Section access control enforced
- [ ] Role-based UI hiding works
- [ ] API-level access control works
- [ ] Direct URL access blocked for unauthorized roles
- [ ] SQL queries filtered by tenant_id

---

## 🐛 Troubleshooting Common Issues

### Issue: "Cannot login - invalid credentials"
**Solution:**
1. Check user exists in Supabase Auth (Authentication → Users)
2. Verify email is correct
3. Ensure "Auto Confirm User" was checked when creating
4. Try resetting password in Supabase Dashboard

### Issue: "User logs in but sees no data"
**Check:**
1. user_tenants mapping exists
2. Tenant has is_active = true
3. Browser console shows correct tenant_id
4. Database has test data with matching tenant_id

### Issue: "Section Master sees all sections (should see only assigned)"
**Check:**
1. section_masters table has correct mapping
2. Employee email matches user auth email exactly
3. verifySectionAccess() is being called
4. Check browser console for errors

### Issue: "Shifts don't save"
**Check:**
1. Browser console for errors
2. Network tab shows 200 response
3. tenant_id is set correctly
4. Unique constraint on shift_assignments table exists
5. User has permission for that section

### Issue: "Real-time updates not working"
**Check:**
1. Supabase Realtime enabled for project
2. Tables have Realtime enabled
3. No errors in browser console
4. Channel subscription successful
5. Filter syntax correct in realtime channel

---

## 📝 Next Steps After Testing

Once all tests pass:

1. **Clean up test data** (optional):
   ```sql
   DELETE FROM shift_assignments WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111';
   DELETE FROM section_masters WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111';
   DELETE FROM shifts WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111';
   DELETE FROM employees WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111';
   DELETE FROM sections WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111';
   DELETE FROM stores WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111';
   DELETE FROM user_tenants WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111';
   DELETE FROM tenants WHERE id = 'a1111111-1111-1111-1111-111111111111';
   ```

2. **Or keep test data** for demos and continued testing

3. **Set up production data** following the same structure

4. **Document any bugs** found during testing

5. **Plan feature enhancements** based on testing insights

---

Congratulations! You now have a fully tested shift management system! 🎉
