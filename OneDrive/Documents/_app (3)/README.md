# Restaurant Shift Management App - Complete Testing Package

## 📦 What's in This Package

This package contains everything you need to understand, set up, and test your restaurant shift management application.

---

## 📚 Documentation Files

### 1. **complete-user-workflow.md** 
**Purpose:** Complete user journey from discovery to daily operations

**Contents:**
- Phase 1: Discovery & Purchase (Pricing, Checkout)
- Phase 2: Approval & Setup (Admin review, account creation)
- Phase 3: First Login (Authentication, role-based redirect)
- Phase 4: Organization Setup (Stores, Sections, Employees, Shifts)
- Phase 5: Daily Operations (Shift Planning)
- Phase 6: Real-time Collaboration
- Phase 7: Advanced Features

**Who should read:** Everyone - Get the big picture of how the app works

**Time to read:** 30-40 minutes

---

### 2. **visual-user-journey.md**
**Purpose:** Visual flowcharts and diagrams

**Contents:**
- Complete user flow diagram (Signup → Daily use)
- Access control decision trees
- Real-time collaboration flow
- System architecture overview
- Database relationships diagram

**Who should read:** Developers, Technical Team

**Time to read:** 15-20 minutes

---

### 3. **quick-reference-guide.md**
**Purpose:** How-to guide for common tasks

**Contents:**
- Admin tasks (Adding stores, sections, employees, shifts)
- Section Master tasks (Planning shifts, monthly view)
- Troubleshooting common issues
- Best practices
- Daily/weekly task checklists

**Who should read:** End Users, Support Team

**Time to read:** 20-30 minutes (Reference as needed)

---

### 4. **complete-testing-guide.md** ⭐ START HERE
**Purpose:** Step-by-step testing instructions

**Contents:**
- Database setup (SQL commands)
- User creation (Supabase Dashboard)
- Complete workflow testing (10+ test scenarios)
- Advanced testing scenarios
- Verification queries
- Troubleshooting

**Who should read:** QA Team, Developers

**Time to complete:** 2-3 hours (Full testing)

---

### 5. **test-data-setup.sql** ⭐ COPY & RUN THIS
**Purpose:** One-script database setup

**Contents:**
- Creates 1 tenant (Test Restaurant Chain)
- Creates 2 stores (Downtown, Uptown)
- Creates 3 sections (2 Kitchen, 1 Counter)
- Creates 5 employees
- Creates 7 shift templates
- Assigns 1 section master
- Includes verification queries

**How to use:**
1. Open Supabase SQL Editor
2. Copy entire file
3. Run
4. Verify with included queries

**Time to run:** 2-3 minutes

---

### 6. **quick-testing-checklist.md**
**Purpose:** Printable testing checklist

**Contents:**
- Setup checklist
- Functional testing checklist
- Security checks
- Data integrity checks
- Success criteria
- Testing notes template

**How to use:**
- Print or keep open while testing
- Check off each item as you test
- Note any issues found

**Time to complete:** 1-2 hours (Guided testing)

---

### 7. **test-credentials.md** ⭐ KEEP THIS HANDY
**Purpose:** All credentials and IDs in one place

**Contents:**
- Test login credentials (3 roles)
- Fixed UUIDs for all test data
- Common SQL snippets
- Browser console commands
- Expected UI states by role
- Database structure overview

**How to use:**
- Keep open during testing
- Copy/paste credentials
- Reference UUIDs for queries
- Quick access to test commands

**Time to read:** 10 minutes (Reference)

---

## 🚀 Quick Start - Testing in 10 Steps

### Step 1: Set Up Database (5 minutes)
```
1. Open: Supabase Dashboard → SQL Editor
2. Open file: test-data-setup.sql
3. Copy entire script
4. Paste in SQL Editor
5. Click "Run"
6. Verify: Should see success messages
```

### Step 2: Create Auth Users (5 minutes)
```
1. Open: Supabase Dashboard → Authentication → Users
2. Click "Add user" → "Create new user"

Create 3 users:
- superadmin@testrestaurant.com (Password: TestPass123!)
- admin@testrestaurant.com (Password: TestPass123!)
- sectionmaster@testrestaurant.com (Password: TestPass123!)

✓ Check "Auto Confirm User" for all three
```

### Step 3: Map Users to Tenant (3 minutes)
```
1. Copy user UUIDs from Auth dashboard
2. In SQL Editor, uncomment STEP 6 in test-data-setup.sql
3. Replace placeholder UUIDs with actual UUIDs
4. Run STEP 6
5. Verify: Run verification query
```

### Step 4: Open Your App (1 minute)
```
Navigate to: http://localhost:8000/login.html
(Or your deployed URL)
```

### Step 5: Test SUPERADMIN (5 minutes)
```
1. Login: superadmin@testrestaurant.com / TestPass123!
2. Verify redirect to admin.html
3. Check all tabs visible
4. View stores, sections, employees
5. Check console: window.currentRole === "SUPERADMIN"
```

### Step 6: Test ADMIN (5 minutes)
```
1. Logout
2. Login: admin@testrestaurant.com / TestPass123!
3. Verify redirect to admin.html
4. Check "Admin Users" tab NOT visible
5. View all data
```

### Step 7: Test SECTION_MASTER (10 minutes)
```
1. Logout
2. Login: sectionmaster@testrestaurant.com / TestPass123!
3. Verify redirect to section.html
4. Check dropdown shows ONLY "Kitchen (DT-KITCHEN)"
5. Select section, select week
6. Verify grid loads with 3 employees
```

### Step 8: Plan & Save Shifts (10 minutes)
```
1. Assign shifts for Monday:
   - Rahul → Morning Shift
   - Amit → Evening Shift
   - Vishal → Night Shift

2. Assign shifts for Tuesday:
   - Rahul → Evening Shift
   - Amit → Morning Shift
   - Vishal → OFF (leave blank)

3. Click "Save Shifts"
4. Verify success message
5. Check database (use query from test-credentials.md)
```

### Step 9: Verify Data (5 minutes)
```
Run verification query in SQL Editor:

SELECT 
  e.full_name,
  sa.work_date,
  sh.shift_name
FROM shift_assignments sa
JOIN employees e ON sa.employee_id = e.id
JOIN shifts sh ON sa.shift_id = sh.id
WHERE sa.tenant_id = 'a1111111-1111-1111-1111-111111111111'
ORDER BY sa.work_date, sh.from_time;

Expected: See Monday (3 assignments) and Tuesday (2 assignments)
```

### Step 10: Test Access Control (5 minutes)
```
1. Stay logged in as Section Master
2. Open browser console (F12)
3. Try to access Counter section:

await RosterAPI.readSectionRoster({
  section_id: 'c2222222-2222-2222-2222-222222222222',
  week_start: '2025-01-06'
})

Expected: Returns empty or error "Unauthorized"
```

---

## ✅ What Success Looks Like

After completing the quick start, you should have:

- ✅ **Database:** 1 tenant, 2 stores, 3 sections, 5 employees, 7 shifts
- ✅ **Users:** 3 auth users mapped to tenant with correct roles
- ✅ **Login:** All 3 roles can login and see appropriate UI
- ✅ **Shifts:** Can plan, save, and retrieve shift assignments
- ✅ **Security:** Section Master can only access assigned section
- ✅ **Data:** All shift assignments saved to database

---

## 📊 Testing Coverage

### What This Package Tests

#### ✅ Authentication
- Login with different roles
- Auto-redirect based on role
- Session management
- Logout

#### ✅ Authorization
- Role-based UI (SUPERADMIN, ADMIN, SECTION_MASTER)
- Section access control
- Admin creation permissions
- Data isolation by tenant

#### ✅ Core Features
- Store management
- Section management
- Employee management
- Shift template creation
- Section master assignment
- Weekly shift planning
- Monthly shift overview

#### ✅ Data Persistence
- Create operations
- Read operations
- Update operations (UPSERT)
- Delete operations
- Data retrieval after login

#### ✅ Real-Time Features
- Live dropdown updates
- Cross-tab synchronization
- Realtime data broadcast

#### ✅ Multi-Tenancy
- Data isolation by tenant_id
- User-tenant mapping
- Role assignment per tenant

---

## 🐛 Common Issues & Solutions

### Issue: "Cannot login"
**Cause:** User not created or auto-confirm not checked
**Solution:** 
1. Check Supabase Auth dashboard
2. Verify user exists
3. Ensure "Auto Confirm" was enabled
4. Try password reset in dashboard

### Issue: "User sees no data after login"
**Cause:** user_tenants mapping missing
**Solution:**
1. Check user_tenants table in SQL Editor
2. Verify mapping exists for user
3. Run STEP 6 with correct user UUID

### Issue: "Section Master sees all sections"
**Cause:** Employee email doesn't match auth email
**Solution:**
1. Verify Amit Singh employee email = sectionmaster@testrestaurant.com
2. Check section_masters table has mapping
3. Ensure verifySectionAccess() is called

### Issue: "Shifts don't save"
**Cause:** Permission denied or network error
**Solution:**
1. Check browser console for errors
2. Verify user has access to section
3. Check network tab for API errors
4. Confirm tenant_id is set correctly

### Issue: "Real-time not working"
**Cause:** Realtime not enabled or subscription failed
**Solution:**
1. Enable Realtime in Supabase project settings
2. Enable Realtime for specific tables
3. Check browser console for subscription errors
4. Verify channel filter syntax

---

## 📈 Next Steps After Testing

### If All Tests Pass:
1. ✅ Keep test data for demos
2. ✅ Document any UI/UX improvements needed
3. ✅ Plan production data migration
4. ✅ Set up production environment
5. ✅ Create user training materials
6. ✅ Launch!

### If Tests Fail:
1. 📝 Document failing tests in checklist
2. 🐛 Create bug reports with:
   - Steps to reproduce
   - Expected vs actual behavior
   - Screenshots/error messages
   - Browser console logs
3. 🔧 Fix issues
4. 🔄 Re-test
5. ✅ Verify fixes

---

## 🎯 Testing Priority

### Must Test (Critical Path):
1. Login (all 3 roles)
2. Auto-redirect based on role
3. Shift planning (create, save, load)
4. Section access control
5. Data persistence

### Should Test (Important):
1. Real-time updates
2. Employee management
3. Monthly view
4. Shift modification
5. Multi-tenancy isolation

### Nice to Test (Enhancement):
1. Leave management
2. Employee deactivation
3. Week navigation
4. Stress testing (full month)
5. Error handling

---

## 📞 Support & Contact

**Technical Issues:**
- Email: payroll.infinitysolutions@gmail.com
- Include: Screenshots, error messages, steps to reproduce

**Documentation Questions:**
- Refer to specific .md files
- Check troubleshooting sections
- Review common issues above

**Feature Requests:**
- Email with detailed description
- Explain business value
- Provide use case examples

---

## 📝 File Reference Matrix

| Need to... | Use this file |
|------------|---------------|
| Understand the big picture | complete-user-workflow.md |
| See visual diagrams | visual-user-journey.md |
| Learn how to use features | quick-reference-guide.md |
| Set up test environment | test-data-setup.sql ⭐ |
| Run systematic tests | complete-testing-guide.md |
| Quick testing checklist | quick-testing-checklist.md |
| Find login credentials | test-credentials.md ⭐ |
| Understand workflow | This README |

---

## 🎓 Recommended Reading Order

### For QA Team:
1. This README (overview)
2. test-credentials.md (reference)
3. test-data-setup.sql (run this)
4. complete-testing-guide.md (detailed testing)
5. quick-testing-checklist.md (systematic testing)

### For Developers:
1. This README (overview)
2. complete-user-workflow.md (understand system)
3. visual-user-journey.md (architecture)
4. test-data-setup.sql (setup)
5. test-credentials.md (reference)

### For End Users:
1. complete-user-workflow.md (understand system)
2. quick-reference-guide.md (how-to guide)
3. test-credentials.md (login info for testing)

### For Product Managers:
1. complete-user-workflow.md (customer journey)
2. This README (testing status)
3. quick-reference-guide.md (feature reference)

---

## 🏆 Success Metrics

Your testing is successful when:

- [ ] All 3 roles can login and see appropriate UI
- [ ] Section access control works (Section Master limited access)
- [ ] Shift planning saves and loads correctly
- [ ] Data persists across login/logout
- [ ] Real-time updates work (optional but nice)
- [ ] Multi-tenancy isolation works (different tenants isolated)
- [ ] No duplicate shift assignments in database
- [ ] Monthly view aggregates correctly
- [ ] All test scenarios in checklist pass
- [ ] No critical bugs found

---

## 🎉 You're Ready!

You now have:
- ✅ Complete documentation of the system
- ✅ Test data setup scripts
- ✅ Step-by-step testing guide
- ✅ Credentials and reference materials
- ✅ Troubleshooting guide
- ✅ Success criteria

**Start with the Quick Start above, then dive deeper into specific testing scenarios using the complete-testing-guide.md**

Good luck with testing! 🚀

---

**Package Version:** 1.0
**Last Updated:** 2025-01-15
**Status:** ✅ Ready for Testing
**Compatibility:** Restaurant Shift Management App v1.0
