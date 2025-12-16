# Quick Testing Checklist ✅

Print this or keep it open while testing your app!

---

## 🔧 SETUP (One-time)

### Database Setup
- [ ] Run `test-data-setup.sql` in Supabase SQL Editor
- [ ] Verify tenant created (Test Restaurant Chain)
- [ ] Verify 2 stores created
- [ ] Verify 3 sections created  
- [ ] Verify 5 employees created
- [ ] Verify 7 shifts created

### Create Users in Supabase Dashboard
Go to: **Authentication → Users → Add User**

- [ ] Create SUPERADMIN user
  ```
  Email: superadmin@testrestaurant.com
  Password: TestPass123!
  Auto Confirm: ✓ YES
  ```

- [ ] Create ADMIN user
  ```
  Email: admin@testrestaurant.com
  Password: TestPass123!
  Auto Confirm: ✓ YES
  ```

- [ ] Create SECTION_MASTER user
  ```
  Email: sectionmaster@testrestaurant.com
  Password: TestPass123!
  Auto Confirm: ✓ YES
  ```

### Map Users to Tenant
- [ ] Copy SUPERADMIN user UUID from Auth dashboard
- [ ] Copy ADMIN user UUID from Auth dashboard
- [ ] Copy SECTION_MASTER user UUID from Auth dashboard
- [ ] Update and run STEP 6 in SQL file with actual UUIDs
- [ ] Verify 3 user_tenants mappings created

### Final Verification
Run this query in SQL Editor:
```sql
SELECT 
  (SELECT COUNT(*) FROM stores WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111') as stores,
  (SELECT COUNT(*) FROM sections WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111') as sections,
  (SELECT COUNT(*) FROM employees WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111') as employees,
  (SELECT COUNT(*) FROM shifts WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111') as shifts,
  (SELECT COUNT(*) FROM user_tenants WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111') as users;
```

Expected: stores=2, sections=3, employees=5, shifts=7, users=3

---

## 🧪 FUNCTIONAL TESTING

### Test 1: SUPERADMIN Login
- [ ] Go to login.html
- [ ] Login with superadmin@testrestaurant.com / TestPass123!
- [ ] Auto-redirects to admin.html
- [ ] All tabs visible (including "Admin Users")
- [ ] Auth chip shows email
- [ ] Console: `window.currentRole` = "SUPERADMIN"

### Test 2: ADMIN Login  
- [ ] Logout
- [ ] Login with admin@testrestaurant.com / TestPass123!
- [ ] Auto-redirects to admin.html
- [ ] All tabs visible EXCEPT "Admin Users"
- [ ] Can view all data
- [ ] Console: `window.currentRole` = "ADMIN"

### Test 3: SECTION_MASTER Login
- [ ] Logout
- [ ] Login with sectionmaster@testrestaurant.com / TestPass123!
- [ ] Auto-redirects to section.html (NOT admin.html)
- [ ] Dropdown shows ONLY "Kitchen (DT-KITCHEN)"
- [ ] Console: `window.currentRole` = "SECTION_MASTER"

### Test 4: Shift Planning (as Section Master)
- [ ] Stay logged in as Section Master
- [ ] Select "Kitchen (DT-KITCHEN)" from dropdown
- [ ] Select current/next week
- [ ] Grid loads with 3 employees (Rahul, Amit, Vishal)
- [ ] Grid shows 7 columns (Mon-Sun)
- [ ] Cells show shift dropdowns

### Test 5: Save Shifts
- [ ] Assign shifts for Monday:
  - [ ] Rahul → Morning Shift
  - [ ] Amit → Evening Shift  
  - [ ] Vishal → Night Prep
- [ ] Assign shifts for Tuesday:
  - [ ] Rahul → Evening Shift
  - [ ] Amit → Morning Shift
  - [ ] Vishal → Leave blank (OFF)
- [ ] Click "Save Shifts"
- [ ] Success message appears
- [ ] Verify in database:
```sql
SELECT e.full_name, sa.work_date, sh.shift_name
FROM shift_assignments sa
JOIN employees e ON sa.employee_id = e.id
JOIN shifts sh ON sa.shift_id = sh.id
WHERE sa.tenant_id = 'a1111111-1111-1111-1111-111111111111'
ORDER BY sa.work_date, sh.from_time;
```

### Test 6: Modify Existing Shifts
- [ ] Keep same week selected
- [ ] Swap Monday shifts (Rahul ↔ Amit)
- [ ] Click "Save Shifts"
- [ ] Verify update in database (Rahul=Evening, Amit=Morning)

### Test 7: Monthly View
- [ ] Scroll to "Saved Shifts — Monthly"
- [ ] Select current month
- [ ] See Monday & Tuesday assignments displayed
- [ ] All dates visible in calendar

### Test 8: Admin Creates New Employee
**Window 1** (keep Section Master logged in on section.html)

**Window 2** (new incognito window):
- [ ] Login as admin@testrestaurant.com
- [ ] Go to Employees tab
- [ ] Create new employee:
  ```
  Code: EMP006
  Name: Rajesh Malhotra
  Email: rajesh@testrestaurant.com
  Store: Test Store - Downtown
  Section: Kitchen
  Status: Active
  ```
- [ ] Click "Create Employee"

**Back to Window 1:**
- [ ] Wait 2-3 seconds
- [ ] Reload section selection
- [ ] Rajesh appears in grid (real-time sync!)

### Test 9: Access Control
As Section Master, try to access Counter section:
- [ ] Open browser console (F12)
- [ ] Run:
```javascript
await RosterAPI.readSectionRoster({
  section_id: 'c2222222-2222-2222-2222-222222222222',
  week_start: '2025-01-06'
})
```
- [ ] Should return empty or error "Unauthorized"
- [ ] Console shows "Unauthorized access attempt"

### Test 10: Multi-Tenancy (Optional)
If you created a second tenant:
- [ ] Login as user from different tenant
- [ ] See NO data from Test Restaurant Chain
- [ ] Complete isolation verified

---

## 🔐 SECURITY CHECKS

- [ ] Section Master cannot see other sections
- [ ] Section Master cannot access admin.html
- [ ] Admin cannot see "Admin Users" tab
- [ ] SUPERADMIN can see everything
- [ ] Different tenants cannot see each other's data
- [ ] Direct URL access blocked (try accessing admin.html as Section Master)

---

## 📊 DATA INTEGRITY CHECKS

### Verify Shift Assignments
```sql
-- Week coverage check
SELECT 
  sa.work_date,
  COUNT(*) as shifts_assigned,
  STRING_AGG(e.full_name, ', ') as employees
FROM shift_assignments sa
JOIN employees e ON sa.employee_id = e.id
WHERE sa.tenant_id = 'a1111111-1111-1111-1111-111111111111'
  AND sa.work_date >= CURRENT_DATE
  AND sa.work_date < CURRENT_DATE + 7
GROUP BY sa.work_date
ORDER BY sa.work_date;
```
- [ ] Monday shows 3 assignments
- [ ] Tuesday shows 2 assignments
- [ ] No duplicate employee+date combinations

### Verify UPSERT Works
```sql
-- Check for duplicates (should return 0)
SELECT 
  employee_id, 
  work_date, 
  COUNT(*) as count
FROM shift_assignments
WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111'
GROUP BY employee_id, work_date
HAVING COUNT(*) > 1;
```
- [ ] Returns 0 rows (no duplicates)

---

## 🎯 EDGE CASES

### Test Employee Deactivation
- [ ] As Admin, deactivate Vishal (Status → Inactive)
- [ ] As Section Master, reload shift grid
- [ ] Vishal should NOT appear in planning grid
- [ ] Existing assignments for Vishal remain in DB

### Test Shift Removal
- [ ] Select a cell with existing shift
- [ ] Clear/remove the shift assignment
- [ ] Save shifts
- [ ] Verify assignment deleted or shift_id = NULL

### Test Week Navigation
- [ ] Plan shifts for Week 1
- [ ] Switch to Week 2, plan different shifts
- [ ] Switch back to Week 1
- [ ] Week 1 shifts still there (correct isolation)

---

## 🚨 ERROR HANDLING

### Test Invalid Login
- [ ] Try wrong password
- [ ] See error message
- [ ] Still on login page

### Test Expired Session
- [ ] Login successfully
- [ ] Wait or manually clear session
- [ ] Try to perform action
- [ ] Should redirect to login

### Test Network Error
- [ ] Turn off internet
- [ ] Try to save shifts
- [ ] Appropriate error message shown

---

## ✅ FINAL VERIFICATION

Run all verification queries from `test-data-setup.sql`:

```sql
-- Complete summary
SELECT 
  (SELECT COUNT(*) FROM stores WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111') as stores,
  (SELECT COUNT(*) FROM sections WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111') as sections,
  (SELECT COUNT(*) FROM employees WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111') as employees,
  (SELECT COUNT(*) FROM shifts WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111') as shifts,
  (SELECT COUNT(*) FROM section_masters WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111') as masters,
  (SELECT COUNT(*) FROM shift_assignments WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111') as assignments,
  (SELECT COUNT(*) FROM user_tenants WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111') as users;
```

Expected Results:
- [ ] stores = 2
- [ ] sections = 3
- [ ] employees = 5 (or 6 if you added Rajesh)
- [ ] shifts = 7
- [ ] masters = 1
- [ ] assignments = 5+ (depending on how much you planned)
- [ ] users = 3

---

## 🎉 SUCCESS CRITERIA

All tests should pass with:
- ✅ All 3 roles work correctly
- ✅ Auto-redirect based on role
- ✅ Access control enforced
- ✅ Shift planning saves and loads
- ✅ Real-time updates work
- ✅ Multi-tenancy isolation works
- ✅ No duplicate assignments
- ✅ Data persists across logins
- ✅ Monthly view aggregates correctly

---

## 📝 TESTING NOTES

Use this space to note any issues found:

**Bugs Found:**
```
1. _______________________________________
2. _______________________________________
3. _______________________________________
```

**Performance Issues:**
```
1. _______________________________________
2. _______________________________________
```

**UX Improvements Needed:**
```
1. _______________________________________
2. _______________________________________
```

**Questions for Dev Team:**
```
1. _______________________________________
2. _______________________________________
```

---

## 🔄 RESET FOR RE-TESTING

To start fresh:

```sql
-- Delete all shift assignments
DELETE FROM shift_assignments WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111';

-- Or delete everything:
DELETE FROM shift_assignments WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111';
DELETE FROM section_masters WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111';
DELETE FROM shifts WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111';
DELETE FROM employees WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111';
DELETE FROM sections WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111';
DELETE FROM stores WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111';
DELETE FROM user_tenants WHERE tenant_id = 'a1111111-1111-1111-1111-111111111111';
DELETE FROM tenants WHERE id = 'a1111111-1111-1111-1111-111111111111';

-- Then re-run test-data-setup.sql
```

---

**Testing Date:** ________________

**Tester Name:** ________________

**Version Tested:** ________________

**Overall Result:** ☐ PASS  ☐ FAIL  ☐ PARTIAL

**Ready for Production:** ☐ YES  ☐ NO  ☐ WITH FIXES
