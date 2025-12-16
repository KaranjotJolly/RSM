# Test Environment - Credentials & Reference

## 🔑 Test Login Credentials

### SUPERADMIN
```
Email: superadmin@testrestaurant.com
Password: TestPass123!
Role: SUPERADMIN
Access: Full system access, can create admins
Redirects to: admin.html
```

### ADMIN
```
Email: admin@testrestaurant.com
Password: TestPass123!
Role: ADMIN
Access: Manage stores, sections, employees, shifts (cannot create admins)
Redirects to: admin.html
```

### SECTION_MASTER
```
Email: sectionmaster@testrestaurant.com
Password: TestPass123!
Role: SECTION_MASTER
Employee: Amit Singh (EMP002)
Access: Only Kitchen (DT-KITCHEN) section
Redirects to: section.html
```

---

## 🆔 Fixed UUIDs Reference

### Tenant
```
ID: a1111111-1111-1111-1111-111111111111
Name: Test Restaurant Chain
Plan: pro
Status: active
```

### Stores
```
Store 1:
ID: b1111111-1111-1111-1111-111111111111
Code: TEST-001
Name: Test Store - Downtown
Address: 123 Main Street, Downtown, Test City, 12345

Store 2:
ID: b2222222-2222-2222-2222-222222222222
Code: TEST-002
Name: Test Store - Uptown
Address: 456 Oak Avenue, Uptown, Test City, 67890
```

### Sections
```
Section 1 (Downtown Kitchen):
ID: c1111111-1111-1111-1111-111111111111
Store: TEST-001 (Downtown)
Code: DT-KITCHEN
Name: Kitchen

Section 2 (Downtown Counter):
ID: c2222222-2222-2222-2222-222222222222
Store: TEST-001 (Downtown)
Code: DT-COUNTER
Name: Front Counter

Section 3 (Uptown Kitchen):
ID: c3333333-3333-3333-3333-333333333333
Store: TEST-002 (Uptown)
Code: UT-KITCHEN
Name: Kitchen
```

### Employees
```
Employee 1:
ID: d1111111-1111-1111-1111-111111111111
Code: EMP001
Name: Rahul Kumar
Email: rahul@testrestaurant.com
Store: Downtown (TEST-001)
Section: Kitchen (DT-KITCHEN)
Status: Active

Employee 2 (Section Master):
ID: d2222222-2222-2222-2222-222222222222
Code: EMP002
Name: Amit Singh
Email: sectionmaster@testrestaurant.com ⭐ (Maps to auth user)
Store: Downtown (TEST-001)
Section: Kitchen (DT-KITCHEN)
Status: Active
Role: Section Master for Kitchen

Employee 3:
ID: d3333333-3333-3333-3333-333333333333
Code: EMP003
Name: Vishal Gupta
Email: vishal@testrestaurant.com
Store: Downtown (TEST-001)
Section: Kitchen (DT-KITCHEN)
Status: Active

Employee 4:
ID: d4444444-4444-4444-4444-444444444444
Code: EMP004
Name: Priya Sharma
Email: priya@testrestaurant.com
Store: Downtown (TEST-001)
Section: Front Counter (DT-COUNTER)
Status: Active

Employee 5:
ID: d5555555-5555-5555-5555-555555555555
Code: EMP005
Name: Neha Patel
Email: neha@testrestaurant.com
Store: Uptown (TEST-002)
Section: Kitchen (UT-KITCHEN)
Status: Active
```

### Shifts
```
Shift 1 (DT Kitchen Morning):
ID: e1111111-1111-1111-1111-111111111111
Section: DT-KITCHEN
Code: KITCHEN-MORNING
Name: Morning Shift
Time: 06:00 - 14:00
Category: REGULAR

Shift 2 (DT Kitchen Evening):
ID: e2222222-2222-2222-2222-222222222222
Section: DT-KITCHEN
Code: KITCHEN-EVENING
Name: Evening Shift
Time: 14:00 - 22:00
Category: REGULAR

Shift 3 (DT Kitchen Night):
ID: e3333333-3333-3333-3333-333333333333
Section: DT-KITCHEN
Code: KITCHEN-NIGHT
Name: Night Shift
Time: 22:00 - 23:59
Category: NIGHT

Shift 4 (DT Counter Day):
ID: e4444444-4444-4444-4444-444444444444
Section: DT-COUNTER
Code: COUNTER-DAY
Name: Day Shift
Time: 09:00 - 17:00
Category: REGULAR

Shift 5 (DT Counter Evening):
ID: e5555555-5555-5555-5555-555555555555
Section: DT-COUNTER
Code: COUNTER-EVENING
Name: Evening Shift
Time: 17:00 - 23:59
Category: REGULAR

Shift 6 (UT Kitchen Morning):
ID: e6666666-6666-6666-6666-666666666666
Section: UT-KITCHEN
Code: UT-KITCHEN-MORNING
Name: Morning Shift
Time: 06:00 - 14:00
Category: REGULAR

Shift 7 (UT Kitchen Evening):
ID: e7777777-7777-7777-7777-777777777777
Section: UT-KITCHEN
Code: UT-KITCHEN-EVENING
Name: Evening Shift
Time: 14:00 - 22:00
Category: REGULAR

Shift 8 (DT Kitchen Early):
ID: e8888888-8888-8888-8888-888888888888
Section: DT-KITCHEN
Code: KITCHEN-EARLY
Name: Early Morning Prep
Time: 02:00 - 06:00
Category: REGULAR
```

---

## 🎯 Quick Access URLs

### Application Pages
```
Home: /home.html
Login: /login.html
Admin Dashboard: /admin.html
Section Master: /section.html
Pricing: /pricing.html
Checkout: /checkout.html
```

### Supabase Dashboard
```
Project: https://app.supabase.com/project/YOUR_PROJECT_ID
SQL Editor: https://app.supabase.com/project/YOUR_PROJECT_ID/sql
Authentication: https://app.supabase.com/project/YOUR_PROJECT_ID/auth/users
Database: https://app.supabase.com/project/YOUR_PROJECT_ID/database/tables
```

---

## 📝 Common SQL Snippets

### Check User Mappings
```sql
SELECT ut.*, t.name, t.plan
FROM user_tenants ut
JOIN tenants t ON ut.tenant_id = t.id
WHERE ut.tenant_id = 'a1111111-1111-1111-1111-111111111111';
```

### Check Section Master Assignment
```sql
SELECT 
  e.full_name,
  e.email,
  s.section_name,
  st.store_name
FROM section_masters sm
JOIN employees e ON sm.employee_id = e.id
JOIN sections s ON sm.section_id = s.id
JOIN stores st ON s.store_id = st.id
WHERE sm.tenant_id = 'a1111111-1111-1111-1111-111111111111';
```

### View All Shift Assignments
```sql
SELECT 
  e.full_name,
  sa.work_date,
  sh.shift_name,
  sh.from_time || ' - ' || sh.to_time as hours,
  s.section_name
FROM shift_assignments sa
JOIN employees e ON sa.employee_id = e.id
JOIN shifts sh ON sa.shift_id = sh.id
JOIN sections s ON sa.section_id = s.id
WHERE sa.tenant_id = 'a1111111-1111-1111-1111-111111111111'
ORDER BY sa.work_date, sh.from_time;
```

### Delete All Shift Assignments (Reset Testing)
```sql
DELETE FROM shift_assignments 
WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111';
```

### Complete Data Summary
```sql
SELECT 
  'Test Restaurant Chain' as tenant,
  (SELECT COUNT(*) FROM stores WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111') as stores,
  (SELECT COUNT(*) FROM sections WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111') as sections,
  (SELECT COUNT(*) FROM employees WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111') as employees,
  (SELECT COUNT(*) FROM shifts WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111') as shifts,
  (SELECT COUNT(*) FROM section_masters WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111') as masters,
  (SELECT COUNT(*) FROM shift_assignments WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111') as assignments,
  (SELECT COUNT(*) FROM user_tenants WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111') as users;
```

---

## 🧪 Browser Console Testing Commands

### Check Current Session
```javascript
// Check tenant
console.log('Tenant ID:', window.currentTenantId);

// Check role
console.log('Role:', window.currentRole);

// Check plan
console.log('Plan:', window.currentTenantPlan);

// Check all globals
console.log({
  tenantId: window.currentTenantId,
  role: window.currentRole,
  plan: window.currentTenantPlan
});
```

### Test Section Access (Section Master)
```javascript
// Try to access assigned section (should work)
const allowed = await window.verifySectionAccess('c1111111-1111-1111-1111-111111111111');
console.log('Access to DT-KITCHEN:', allowed); // Should be true

// Try to access non-assigned section (should fail)
const denied = await window.verifySectionAccess('c2222222-2222-2222-2222-222222222222');
console.log('Access to DT-COUNTER:', denied); // Should be false
```

### Read Roster Data
```javascript
// Load shift data for testing
const roster = await window.RosterAPI.readSectionRoster({
  section_id: 'c1111111-1111-1111-1111-111111111111',
  week_start: '2025-01-06' // Use actual Monday date
});
console.log('Roster:', roster);
```

### Save Test Shifts
```javascript
// Save a test shift assignment
await window.RosterAPI.saveSectionRoster({
  section_id: 'c1111111-1111-1111-1111-111111111111',
  week_start: '2025-01-06',
  assignments: [
    {
      employee_id: 'd1111111-1111-1111-1111-111111111111', // Rahul
      shift_id: 'e1111111-1111-1111-1111-111111111111', // Morning
      work_date: '2025-01-06' // Monday
    }
  ]
});
```

---

## 🎨 Expected UI States by Role

### SUPERADMIN View (admin.html)
```
✅ Stores tab
✅ Sections tab
✅ Employees tab
✅ Section Masters tab
✅ Shifts tab
✅ Admin Users tab ⭐ (Only SUPERADMIN sees this)
✅ Can create/edit/delete everything
```

### ADMIN View (admin.html)
```
✅ Stores tab
✅ Sections tab
✅ Employees tab
✅ Section Masters tab
✅ Shifts tab
❌ Admin Users tab (Hidden)
✅ Can create/edit/delete (except admins)
```

### SECTION_MASTER View (section.html)
```
✅ Section dropdown (ONLY assigned sections)
   - Kitchen (DT-KITCHEN) ⭐ (Can access)
   - Front Counter ❌ (Hidden)
   - Uptown Kitchen ❌ (Hidden)
✅ Shift Management tab
✅ Leave Management tab
✅ Can plan shifts for assigned section only
❌ Cannot access admin.html
```

---

## 🔄 Role-Based Redirects

### On Login:
```
SUPERADMIN → admin.html
ADMIN → admin.html
SECTION_MASTER → section.html
```

### Manual Navigation:
```
SUPERADMIN:
  - Can access admin.html ✅
  - Can access section.html ✅

ADMIN:
  - Can access admin.html ✅
  - Can access section.html ✅

SECTION_MASTER:
  - Tries admin.html → Redirects to section.html
  - Can access section.html ✅
```

---

## 📊 Expected Database State After Setup

### Counts
```
Tenants: 1
Stores: 2
Sections: 3
Employees: 5
Shifts: 8
Section Masters: 1
User-Tenant Mappings: 3
Shift Assignments: 0 (until you plan shifts)
```

### Data Relationships
```
Test Restaurant Chain (Tenant)
├── Test Store - Downtown (Store 1)
│   ├── Kitchen (Section 1)
│   │   ├── Rahul Kumar (Employee 1)
│   │   ├── Amit Singh (Employee 2) ⭐ Section Master
│   │   ├── Vishal Gupta (Employee 3)
│   │   └── Shifts: Morning, Evening, Night
│   └── Front Counter (Section 2)
│       ├── Priya Sharma (Employee 4)
│       └── Shifts: Day, Evening
└── Test Store - Uptown (Store 2)
    └── Kitchen (Section 3)
        ├── Neha Patel (Employee 5)
        └── Shifts: Morning, Evening
```

---

## 🚨 Important Notes

1. **Email Match Critical**: 
   - Employee "Amit Singh" has email: sectionmaster@testrestaurant.com
   - This MUST match the Auth user's email for section master access to work
   - verifySectionAccess() looks up employee by email

2. **Fixed UUIDs**:
   - All UUIDs in test data are hardcoded for consistency
   - Makes testing repeatable
   - Easy to reference in queries

3. **User UUIDs Variable**:
   - Auth user UUIDs are generated by Supabase
   - You must copy actual UUIDs from Auth dashboard
   - Update user_tenants mappings with real UUIDs

4. **Tenant Isolation**:
   - Every query filters by tenant_id
   - Test data all belongs to one tenant
   - Create second tenant to test multi-tenancy

5. **Password Policy**:
   - All test passwords: TestPass123!
   - Meets typical password requirements
   - Change in production!

---

## 📞 Support & Resources

**Documentation Files:**
- complete-user-workflow.md - Full user journey
- visual-user-journey.md - Flow diagrams
- quick-reference-guide.md - How-to guide
- complete-testing-guide.md - Detailed testing steps
- test-data-setup.sql - Database setup script
- quick-testing-checklist.md - Testing checklist
- test-credentials.md - This file!

**Supabase Documentation:**
- Auth: https://supabase.com/docs/guides/auth
- Database: https://supabase.com/docs/guides/database
- Realtime: https://supabase.com/docs/guides/realtime

**App Support:**
- Email: payroll.infinitysolutions@gmail.com

---

**Last Updated:** 2025-01-15
**Environment:** Test/Development
**Status:** ✅ Ready for Testing
