-- ============================================================================
-- RESTAURANT SHIFT MANAGEMENT - COMPLETE TEST DATA SETUP
-- ============================================================================
-- Run this entire script in Supabase SQL Editor to set up test environment
-- Then create users manually in Supabase Dashboard (Authentication → Users)
-- ============================================================================

-- STEP 1: Create Test Tenant
-- ============================================================================
INSERT INTO tenants (id, name, status, plan, created_at)
VALUES (
  'a1111111-1111-1111-1111-111111111111',
  'Test Restaurant Chain',
  'active',
  'pro',
  NOW()
)
ON CONFLICT (id) DO UPDATE 
SET name = EXCLUDED.name,
    status = EXCLUDED.status,
    plan = EXCLUDED.plan;

-- STEP 2: Create Test Stores
-- ============================================================================
INSERT INTO stores (id, tenant_id, store_code, store_name, store_address, is_active, created_at)
VALUES 
(
  'b1111111-1111-1111-1111-111111111111',
  'a1111111-1111-1111-1111-111111111111',
  'TEST-001',
  'Test Store - Downtown',
  '123 Main Street, Downtown, Test City, 12345',
  true,
  NOW()
),
(
  'b2222222-2222-2222-2222-222222222222',
  'a1111111-1111-1111-1111-111111111111',
  'TEST-002',
  'Test Store - Uptown',
  '456 Oak Avenue, Uptown, Test City, 67890',
  true,
  NOW()
)
ON CONFLICT (id) DO UPDATE 
SET store_name = EXCLUDED.store_name,
    store_address = EXCLUDED.store_address,
    is_active = EXCLUDED.is_active;

-- STEP 3: Create Test Sections
-- ============================================================================
INSERT INTO sections (id, tenant_id, store_id, section_code, section_name, is_active, created_at)
VALUES 
(
  'c1111111-1111-1111-1111-111111111111',
  'a1111111-1111-1111-1111-111111111111',
  'b1111111-1111-1111-1111-111111111111',
  'DT-KITCHEN',
  'Kitchen',
  true,
  NOW()
),
(
  'c2222222-2222-2222-2222-222222222222',
  'a1111111-1111-1111-1111-111111111111',
  'b1111111-1111-1111-1111-111111111111',
  'DT-COUNTER',
  'Front Counter',
  true,
  NOW()
),
(
  'c3333333-3333-3333-3333-333333333333',
  'a1111111-1111-1111-1111-111111111111',
  'b2222222-2222-2222-2222-222222222222',
  'UT-KITCHEN',
  'Kitchen',
  true,
  NOW()
)
ON CONFLICT (id) DO UPDATE 
SET section_name = EXCLUDED.section_name,
    is_active = EXCLUDED.is_active;

-- STEP 4: Create Test Employees
-- ============================================================================
INSERT INTO employees (id, tenant_id, store_id, section_id, employee_code, full_name, email, status, created_at)
VALUES 
(
  'd1111111-1111-1111-1111-111111111111',
  'a1111111-1111-1111-1111-111111111111',
  'b1111111-1111-1111-1111-111111111111',
  'c1111111-1111-1111-1111-111111111111',
  'EMP001',
  'Rahul Kumar',
  'rahul@testrestaurant.com',
  'active',
  NOW()
),
(
  'd2222222-2222-2222-2222-222222222222',
  'a1111111-1111-1111-1111-111111111111',
  'b1111111-1111-1111-1111-111111111111',
  'c1111111-1111-1111-1111-111111111111',
  'EMP002',
  'Amit Singh',
  'sectionmaster@testrestaurant.com',
  'active',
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
  NOW()
),
(
  'd4444444-4444-4444-4444-444444444444',
  'a1111111-1111-1111-1111-111111111111',
  'b1111111-1111-1111-1111-111111111111',
  'c2222222-2222-2222-2222-222222222222',
  'EMP004',
  'Priya Sharma',
  'priya@testrestaurant.com',
  'active',
  NOW()
),
(
  'd5555555-5555-5555-5555-555555555555',
  'a1111111-1111-1111-1111-111111111111',
  'b2222222-2222-2222-2222-222222222222',
  'c3333333-3333-3333-3333-333333333333',
  'EMP005',
  'Neha Patel',
  'neha@testrestaurant.com',
  'active',
  NOW()
)
ON CONFLICT (id) DO UPDATE 
SET full_name = EXCLUDED.full_name,
    email = EXCLUDED.email,
    status = EXCLUDED.status;

-- STEP 5: Create Shift Templates
-- ============================================================================
INSERT INTO shifts (id, tenant_id, section_id, store_id, shift_code, shift_name, category, from_time, to_time, is_active, created_at)
VALUES 
-- Kitchen Shifts
(
  'e1111111-1111-1111-1111-111111111111',
  'a1111111-1111-1111-1111-111111111111',
  'c1111111-1111-1111-1111-111111111111',
  'b1111111-1111-1111-1111-111111111111',
  'KITCHEN-MORNING',
  'Morning Shift',
  'REGULAR',
  '06:00:00',
  '14:00:00',
  true,
  NOW()
),
(
  'e2222222-2222-2222-2222-222222222222',
  'a1111111-1111-1111-1111-111111111111',
  'c1111111-1111-1111-1111-111111111111',
  'b1111111-1111-1111-1111-111111111111',
  'KITCHEN-EVENING',
  'Evening Shift',
  'REGULAR',
  '14:00:00',
  '22:00:00',
  true,
  NOW()
),
(
  'e3333333-3333-3333-3333-333333333333',
  'a1111111-1111-1111-1111-111111111111',
  'c1111111-1111-1111-1111-111111111111',
  'b1111111-1111-1111-1111-111111111111',
  'KITCHEN-NIGHT',
  'Night Shift',
  'NIGHT',
  '22:00:00',
  '23:59:59',
  true,
  NOW()
),
-- Counter Shifts
(
  'e4444444-4444-4444-4444-444444444444',
  'a1111111-1111-1111-1111-111111111111',
  'c2222222-2222-2222-2222-222222222222',
  'b1111111-1111-1111-1111-111111111111',
  'COUNTER-DAY',
  'Day Shift',
  'REGULAR',
  '09:00:00',
  '17:00:00',
  true,
  NOW()
),
(
  'e5555555-5555-5555-5555-555555555555',
  'a1111111-1111-1111-1111-111111111111',
  'c2222222-2222-2222-2222-222222222222',
  'b1111111-1111-1111-1111-111111111111',
  'COUNTER-EVENING',
  'Evening Shift',
  'REGULAR',
  '17:00:00',
  '23:59:59',
  true,
  NOW()
),
-- Uptown Kitchen Shifts
(
  'e6666666-6666-6666-6666-666666666666',
  'a1111111-1111-1111-1111-111111111111',
  'c3333333-3333-3333-3333-333333333333',
  'b2222222-2222-2222-2222-222222222222',
  'UT-KITCHEN-MORNING',
  'Morning Shift',
  'REGULAR',
  '06:00:00',
  '14:00:00',
  true,
  NOW()
),
(
  'e7777777-7777-7777-7777-777777777777',
  'a1111111-1111-1111-1111-111111111111',
  'c3333333-3333-3333-3333-333333333333',
  'b2222222-2222-2222-2222-222222222222',
  'UT-KITCHEN-EVENING',
  'Evening Shift',
  'REGULAR',
  '14:00:00',
  '22:00:00',
  true,
  NOW()
),
-- Additional Early Morning Prep Shift (doesn't cross midnight)
(
  'e8888888-8888-8888-8888-888888888888',
  'a1111111-1111-1111-1111-111111111111',
  'c1111111-1111-1111-1111-111111111111',
  'b1111111-1111-1111-1111-111111111111',
  'KITCHEN-EARLY',
  'Early Morning Prep',
  'REGULAR',
  '02:00:00',
  '06:00:00',
  true,
  NOW()
)
ON CONFLICT (id) DO UPDATE 
SET shift_name = EXCLUDED.shift_name,
    from_time = EXCLUDED.from_time,
    to_time = EXCLUDED.to_time,
    is_active = EXCLUDED.is_active;

-- ============================================================================
-- MANUAL STEP: Create Users in Supabase Dashboard
-- ============================================================================
-- Go to: Supabase Dashboard → Authentication → Users → Add User
-- 
-- User 1 - SUPERADMIN:
--   Email: superadmin@testrestaurant.com
--   Password: TestPass123!
--   Auto Confirm: YES
--
-- User 2 - ADMIN:
--   Email: admin@testrestaurant.com
--   Password: TestPass123!
--   Auto Confirm: YES
--
-- User 3 - SECTION_MASTER:
--   Email: sectionmaster@testrestaurant.com
--   Password: TestPass123!
--   Auto Confirm: YES
--
-- After creating users, copy their UUIDs and run the next section
-- ============================================================================

-- STEP 6: Map Users to Tenant (REPLACE UUIDs WITH ACTUAL VALUES)
-- ============================================================================
-- Run this AFTER creating users in Supabase Auth Dashboard
-- Replace 'YOUR-X-USER-UUID' with actual UUIDs from Authentication → Users

/*
-- Map SUPERADMIN
INSERT INTO user_tenants (user_id, tenant_id, role, created_at)
VALUES (
  'YOUR-SUPERADMIN-USER-UUID',  -- ⚠️ REPLACE THIS
  'a1111111-1111-1111-1111-111111111111',
  'SUPERADMIN',
  NOW()
)
ON CONFLICT (user_id, tenant_id) DO UPDATE SET role = EXCLUDED.role;

-- Map ADMIN
INSERT INTO user_tenants (user_id, tenant_id, role, created_at)
VALUES (
  'YOUR-ADMIN-USER-UUID',  -- ⚠️ REPLACE THIS
  'a1111111-1111-1111-1111-111111111111',
  'ADMIN',
  NOW()
)
ON CONFLICT (user_id, tenant_id) DO UPDATE SET role = EXCLUDED.role;

-- Map SECTION_MASTER
INSERT INTO user_tenants (user_id, tenant_id, role, created_at)
VALUES (
  'YOUR-SECTIONMASTER-USER-UUID',  -- ⚠️ REPLACE THIS
  'a1111111-1111-1111-1111-111111111111',
  'SECTION_MASTER',
  NOW()
)
ON CONFLICT (user_id, tenant_id) DO UPDATE SET role = EXCLUDED.role;
*/

-- STEP 7: Assign Section Master
-- ============================================================================
-- Assign Amit Singh (EMP002) as Section Master for Downtown Kitchen
INSERT INTO section_masters (tenant_id, employee_id, section_id, created_at)
VALUES (
  'a1111111-1111-1111-1111-111111111111',
  'd2222222-2222-2222-2222-222222222222',  -- Amit Singh
  'c1111111-1111-1111-1111-111111111111',  -- DT-KITCHEN
  NOW()
)
ON CONFLICT (tenant_id, employee_id, section_id) DO NOTHING;

-- ============================================================================
-- VERIFICATION QUERIES
-- ============================================================================

-- Check complete setup
SELECT 
  'Test Setup Summary' as info,
  (SELECT COUNT(*) FROM tenants WHERE id = 'a1111111-1111-1111-1111-111111111111') as tenants,
  (SELECT COUNT(*) FROM stores WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111') as stores,
  (SELECT COUNT(*) FROM sections WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111') as sections,
  (SELECT COUNT(*) FROM employees WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111') as employees,
  (SELECT COUNT(*) FROM shifts WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111') as shifts,
  (SELECT COUNT(*) FROM section_masters WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111') as section_masters,
  (SELECT COUNT(*) FROM user_tenants WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111') as users;

-- Expected output:
-- tenants: 1
-- stores: 2
-- sections: 3
-- employees: 5
-- shifts: 8
-- section_masters: 1
-- users: 3 (after manual user creation)

-- View all stores
SELECT * FROM stores WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111';

-- View all sections with store names
SELECT s.section_code, s.section_name, st.store_name
FROM sections s
JOIN stores st ON s.store_id = st.id
WHERE s.tenant_id = 'a1111111-1111-1111-1111-111111111111'
ORDER BY st.store_name, s.section_name;

-- View all employees with section and store
SELECT 
  e.employee_code, 
  e.full_name, 
  e.email,
  s.section_name,
  st.store_name,
  e.status
FROM employees e
JOIN sections s ON e.section_id = s.id
JOIN stores st ON e.store_id = st.id
WHERE e.tenant_id = 'a1111111-1111-1111-1111-111111111111'
ORDER BY e.employee_code;

-- View all shifts with section names
SELECT 
  sh.shift_code,
  sh.shift_name,
  s.section_name,
  sh.from_time,
  sh.to_time,
  sh.category
FROM shifts sh
JOIN sections s ON sh.section_id = s.id
WHERE sh.tenant_id = 'a1111111-1111-1111-1111-111111111111'
ORDER BY s.section_name, sh.from_time;

-- View section master assignments
SELECT 
  e.full_name as section_master,
  e.email,
  s.section_name,
  st.store_name
FROM section_masters sm
JOIN employees e ON sm.employee_id = e.id
JOIN sections s ON sm.section_id = s.id
JOIN stores st ON s.store_id = st.id
WHERE sm.tenant_id = 'a1111111-1111-1111-1111-111111111111';

-- View user-tenant mappings (run AFTER creating auth users)
SELECT 
  ut.role,
  t.name as tenant_name,
  t.plan
FROM user_tenants ut
JOIN tenants t ON ut.tenant_id = t.id
WHERE ut.tenant_id = 'a1111111-1111-1111-1111-111111111111';

-- ============================================================================
-- CLEANUP SCRIPT (Run this to remove all test data)
-- ============================================================================
/*
-- Uncomment to delete all test data:

DELETE FROM shift_assignments WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111';
DELETE FROM section_masters WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111';
DELETE FROM shifts WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111';
DELETE FROM employees WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111';
DELETE FROM sections WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111';
DELETE FROM stores WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111';
DELETE FROM user_tenants WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111';
DELETE FROM tenants WHERE id = 'a1111111-1111-1111-1111-111111111111';

-- Also delete auth users manually from Supabase Dashboard:
-- Authentication → Users → Delete:
-- - superadmin@testrestaurant.com
-- - admin@testrestaurant.com
-- - sectionmaster@testrestaurant.com
*/

-- ============================================================================
-- END OF SETUP SCRIPT
-- ============================================================================
-- Next steps:
-- 1. Run this entire script in Supabase SQL Editor
-- 2. Create 3 users manually in Supabase Dashboard (see instructions above)
-- 3. Get user UUIDs and uncomment/update STEP 6 to map users
-- 4. Run STEP 6 separately
-- 5. Verify using the verification queries above
-- 6. Start testing the app!
-- ============================================================================
