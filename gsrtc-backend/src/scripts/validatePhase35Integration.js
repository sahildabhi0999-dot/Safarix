import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import { connectDB } from '../config/db.js';
import {
  User,
  PassengerProfile,
  Conductor,
  BusType,
  Bus,
  Route,
  RouteStop,
  Schedule,
  EmergencyContact,
} from '../models/index.js';
import * as authController from '../controllers/authController.js';
import * as busController from '../controllers/busController.js';
import * as routeController from '../controllers/routeController.js';
import * as scheduleController from '../controllers/scheduleController.js';

dotenv.config();
process.env.NODE_ENV = 'test';
process.env.DEMO_REVIEW_MODE = 'true';

// Helper to create mock Express req/res
function createMockReqRes(reqData = {}) {
  const req = {
    body: reqData.body || {},
    query: reqData.query || {},
    params: reqData.params || {},
    headers: reqData.headers || {},
    user: reqData.user || null,
  };

  let statusCode = 200;
  let responseData = null;

  const res = {
    status(code) {
      statusCode = code;
      return res;
    },
    json(data) {
      responseData = data;
      return res;
    },
    getStatusCode() {
      return statusCode;
    },
    getData() {
      return responseData;
    },
  };

  return { req, res };
}

async function cleanupTestRecords() {
  await User.deleteMany({ email: /^test_/i });
  await User.deleteMany({ mobile: /^99999/ });
  await PassengerProfile.deleteMany({ fullName: /^TEST_/ });
  await Conductor.deleteMany({ employeeId: /^TEST_/ });
  await Bus.deleteMany({ busNumber: /^TEST_/ });
  await BusType.deleteMany({ typeName: /^TEST_/ });
  await Route.deleteMany({ routeCode: /^TEST_/ });
  await Schedule.deleteMany({ travelDate: '2026-10-15' });
  await EmergencyContact.deleteMany({ contactName: /^TEST_/ });
}

async function runValidation() {
  console.log('\n======================================================');
  console.log(' GSRTC Smart Bus Tracker - Phase 3.5 Integration Tests');
  console.log('======================================================\n');

  await connectDB();
  await cleanupTestRecords();

  let passedTests = 0;
  let failedTests = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`  ✅ PASS: ${message}`);
      passedTests++;
    } else {
      console.error(`  ❌ FAIL: ${message}`);
      failedTests++;
    }
  }

  try {
    // ------------------------------------------------------------------
    // TEST SUITE 1: Passenger Registration, Login & Profile
    // ------------------------------------------------------------------
    console.log('\n--- Test Suite 1: Passenger Registration, Login & Profile ---');

    // 1.1 Registration
    const regReqRes = createMockReqRes({
      body: {
        fullName: 'TEST_Passenger Name',
        email: 'test_passenger@gsrtc.test',
        mobile: '9999900001',
        password: 'Password@123',
        dob: '2000-01-01',
        gender: 'Male',
      },
    });
    await authController.register(regReqRes.req, regReqRes.res);
    const regResult = regReqRes.res.getData();
    assert(regReqRes.res.getStatusCode() === 201 && regResult.success && regResult.token, 'Passenger registration returns 201 with JWT token');
    const passengerToken = regResult.token;
    const passengerId = regResult.user.id;

    // 1.2 Duplicate Registration Check
    const dupReqRes = createMockReqRes({
      body: {
        fullName: 'TEST_Duplicate',
        email: 'test_passenger@gsrtc.test',
        mobile: '9999900001',
        password: 'Password@123',
      },
    });
    await authController.register(dupReqRes.req, dupReqRes.res);
    assert(dupReqRes.res.getStatusCode() === 400 && dupReqRes.res.getData().errors, 'Duplicate email/mobile rejected with 400 and error map');

    // 1.3 Login with Email
    const loginEmailReqRes = createMockReqRes({
      body: {
        identifier: 'test_passenger@gsrtc.test',
        password: 'Password@123',
      },
    });
    await authController.login(loginEmailReqRes.req, loginEmailReqRes.res);
    assert(loginEmailReqRes.res.getStatusCode() === 200 && loginEmailReqRes.res.getData().user.email === 'test_passenger@gsrtc.test', 'Passenger login with email succeeds');

    // 1.4 Login with Mobile Number
    const loginMobileReqRes = createMockReqRes({
      body: {
        identifier: '9999900001',
        password: 'Password@123',
      },
    });
    await authController.login(loginMobileReqRes.req, loginMobileReqRes.res);
    assert(loginMobileReqRes.res.getStatusCode() === 200 && loginMobileReqRes.res.getData().user.mobile === '9999900001', 'Passenger login with mobile number succeeds');

    // 1.5 Incorrect Password Rejection
    const badPassReqRes = createMockReqRes({
      body: {
        identifier: 'test_passenger@gsrtc.test',
        password: 'WrongPassword',
      },
    });
    await authController.login(badPassReqRes.req, badPassReqRes.res);
    assert(badPassReqRes.res.getStatusCode() === 401 && badPassReqRes.res.getData().field === 'password', 'Incorrect password rejected with 401 and field: "password"');

    // 1.6 Current User Restoration (/auth/me)
    const meReqRes = createMockReqRes({
      user: { id: passengerId, email: 'test_passenger@gsrtc.test', role: 'USER' },
    });
    await authController.getMe(meReqRes.req, meReqRes.res);
    assert(meReqRes.res.getStatusCode() === 200 && meReqRes.res.getData().user.fullName === 'TEST_Passenger Name', 'Current user restoration (/auth/me) returns profile details');

    // 1.7 Profile Update
    const updateProfReqRes = createMockReqRes({
      user: { id: passengerId, email: 'test_passenger@gsrtc.test', role: 'USER' },
      body: {
        fullName: 'TEST_Passenger Updated',
        gender: 'Other',
      },
    });
    await authController.updateProfile(updateProfReqRes.req, updateProfReqRes.res);
    assert(updateProfReqRes.res.getStatusCode() === 200 && updateProfReqRes.res.getData().user.fullName === 'TEST_Passenger Updated', 'Profile update (/users/profile) updates and returns user');

    // 1.8 Emergency Contacts CRUD
    const addEmerReqRes = createMockReqRes({
      user: { id: passengerId },
      body: {
        contactName: 'TEST_Emergency Contact 1',
        relationship: 'Sibling',
        phone: '9999900099',
      },
    });
    await authController.addEmergencyContact(addEmerReqRes.req, addEmerReqRes.res);
    const emerId = addEmerReqRes.res.getData().data._id;
    assert(addEmerReqRes.res.getStatusCode() === 201 && emerId, 'Emergency contact created successfully');

    const getEmerReqRes = createMockReqRes({ user: { id: passengerId } });
    await authController.getEmergencyContacts(getEmerReqRes.req, getEmerReqRes.res);
    assert(getEmerReqRes.res.getStatusCode() === 200 && getEmerReqRes.res.getData().data.length > 0, 'Emergency contacts listing returns active contacts');

    const delEmerReqRes = createMockReqRes({ user: { id: passengerId }, params: { id: emerId } });
    await authController.deleteEmergencyContact(delEmerReqRes.req, delEmerReqRes.res);
    assert(delEmerReqRes.res.getStatusCode() === 200, 'Emergency contact deleted successfully');

    // ------------------------------------------------------------------
    // TEST SUITE 2: Conductor Authentication (Intercity & Local)
    // ------------------------------------------------------------------
    console.log('\n--- Test Suite 2: Conductor Authentication ---');

    // Setup isolated test Conductor User & records
    const hash = await bcrypt.hash('Conductor@Pass1', 10);
    const condUser = await User.create({
      email: 'test_conductor@gsrtc.test',
      mobile: '9999900010',
      passwordHash: hash,
      role: 'CONDUCTOR',
      status: 'ACTIVE',
    });

    const intercityCond = await Conductor.create({
      userId: condUser._id,
      employeeId: 'TEST_COND01',
      fullName: 'TEST_Intercity Conductor',
      phone: '9999900010',
      conductorType: 'INTERCITY',
    });

    const localCondUser = await User.create({
      email: 'test_local_conductor@gsrtc.test',
      mobile: '9999900011',
      passwordHash: hash,
      role: 'CONDUCTOR',
      status: 'ACTIVE',
    });

    const localCond = await Conductor.create({
      userId: localCondUser._id,
      employeeId: 'TEST_LOCAL01',
      fullName: 'TEST_Local Conductor',
      phone: '9999900011',
      conductorType: 'LOCAL',
    });

    // 2.1 Intercity Conductor Login
    const condLoginReqRes = createMockReqRes({
      body: { employeeId: 'TEST_COND01', password: 'Conductor@Pass1' },
    });
    await authController.conductorLogin(condLoginReqRes.req, condLoginReqRes.res);
    const condData = condLoginReqRes.res.getData();
    assert(
      condLoginReqRes.res.getStatusCode() === 200 &&
        condData.success &&
        condData.token &&
        condData.conductor.conductorType === 'INTERCITY',
      'Intercity conductor login succeeds with JWT and mapped conductor profile'
    );

    // 2.2 Local Conductor Login
    const localLoginReqRes = createMockReqRes({
      body: { employeeId: 'TEST_LOCAL01', password: 'Conductor@Pass1' },
    });
    await authController.conductorLogin(localLoginReqRes.req, localLoginReqRes.res);
    const localData = localLoginReqRes.res.getData();
    assert(
      localLoginReqRes.res.getStatusCode() === 200 &&
        localData.success &&
        localData.token &&
        localData.conductor.conductorType === 'LOCAL',
      'Local conductor login succeeds with JWT and mapped conductor profile'
    );

    // 2.3 Conductor Invalid Credentials
    const badCondReqRes = createMockReqRes({
      body: { employeeId: 'TEST_COND01', password: 'WrongPassword' },
    });
    await authController.conductorLogin(badCondReqRes.req, badCondReqRes.res);
    assert(badCondReqRes.res.getStatusCode() === 401, 'Conductor bad password rejected with 401');

    console.log('\n--- Test Suite 3: Admin Authentication ---');
    // Always use dedicated isolated test admin to avoid touching existing database admin accounts
    const adminEmail = 'test_integration_admin@safarix.test';
    const adminPass = 'Admin@Pass1';
    let adminRecord = await User.findOne({ email: adminEmail });

    if (!adminRecord) {
      const adminHash = await bcrypt.hash(adminPass, 10);
      adminRecord = await User.create({
        email: adminEmail,
        mobile: '9999900099',
        passwordHash: adminHash,
        role: 'ADMIN',
        status: 'ACTIVE',
      });
    }

    const adminLoginReqRes = createMockReqRes({
      body: { username: adminEmail, password: adminPass },
    });
    await authController.adminLogin(adminLoginReqRes.req, adminLoginReqRes.res);
    const adminLoginData = adminLoginReqRes.res.getData();
    assert(
      adminLoginReqRes.res.getStatusCode() === 200 &&
        adminLoginData.success &&
        adminLoginData.token &&
        adminLoginData.user.role === 'ADMIN',
      'Admin login (/auth/admin/login) verifies role ADMIN and returns JWT token'
    );

    // ------------------------------------------------------------------
    // TEST SUITE 4: Passenger Bus Search (/search/buses)
    // ------------------------------------------------------------------
    console.log('\n--- Test Suite 4: Passenger Bus Search ---');

    // Seed isolated test route, bus type, bus, and schedule
    const testRoute = await Route.create({
      routeCode: 'TEST_AHM_SUR',
      routeName: 'TEST Ahmedabad → Surat Express',
      source: 'TEST_Ahmedabad',
      destination: 'TEST_Surat',
      distanceKm: 260,
      durationMinutes: 250,
      routeCategory: 'INTERCITY',
      status: 'ACTIVE',
    });

    const testBusType = await BusType.create({
      typeName: 'TEST_AC Sleeper',
      totalSeats: 30,
      amenities: ['WiFi', 'Charging Point', 'Blanket'],
    });

    const testBus = await Bus.create({
      busNumber: 'TEST_GJ01_9999',
      registrationNumber: 'TEST_GJ01_9999',
      busName: 'TEST Gurjar Nagari',
      busTypeId: testBusType._id,
      busCategory: 'INTERCITY',
      status: 'ACTIVE',
    });

    const testSchedule = await Schedule.create({
      busId: testBus._id,
      routeId: testRoute._id,
      travelDate: '2026-10-15',
      departureTime: '06:40',
      arrivalTime: '10:50',
      baseFare: 420,
      totalSeats: 30,
      availableSeats: 15,
      status: 'SCHEDULED',
    });

    // 4.1 Search buses endpoint
    const searchReqRes = createMockReqRes({
      query: {
        from: 'TEST_Ahmedabad',
        to: 'TEST_Surat',
        date: '2026-10-15',
        passengers: 2,
      },
    });
    await busController.searchBuses(searchReqRes.req, searchReqRes.res);
    const searchData = searchReqRes.res.getData();

    assert(
      searchReqRes.res.getStatusCode() === 200 &&
        searchData.success &&
        Array.isArray(searchData.results) &&
        searchData.results.length === 1,
      'Search buses (/search/buses) unwraps results array matching route and date'
    );

    const busResult = searchData.results[0];
    assert(
      busResult.busNumber === 'TEST_GJ01_9999' &&
        busResult.fare === 420 &&
        busResult.availableSeats === 15 &&
        busResult.busType === 'TEST_AC Sleeper' &&
        busResult.from === 'TEST_Ahmedabad' &&
        busResult.to === 'TEST_Surat',
      'Search result fields match expected passenger card properties'
    );

    // 4.2 Empty state for unmatched route
    const emptySearchReqRes = createMockReqRes({
      query: { from: 'NonExistentCityA', to: 'NonExistentCityB' },
    });
    await busController.searchBuses(emptySearchReqRes.req, emptySearchReqRes.res);
    assert(
      emptySearchReqRes.res.getStatusCode() === 200 &&
        emptySearchReqRes.res.getData().results.length === 0,
      'Unmatched search yields empty results array gracefully'
    );

    // ------------------------------------------------------------------
    // TEST SUITE 5: Admin CRUD & Safarix Response Adapters
    // ------------------------------------------------------------------
    console.log('\n--- Test Suite 5: Admin CRUD & Safarix Response Adapters ---');

    // 5.1 Route creation with STRING-ARRAY stop format
    const createRouteStrReqRes = createMockReqRes({
      body: {
        code: 'TEST_STR_ROUTE',
        name: 'TEST String Route',
        source: 'TEST_Origin',
        destination: 'TEST_Dest',
        distance: '150 km',
        duration: '2h 30m',
        stops: ['Stop One', 'Stop Two', 'Stop Three'],
      },
    });
    await routeController.createRoute(createRouteStrReqRes.req, createRouteStrReqRes.res);
    const createdRouteStrData = createRouteStrReqRes.res.getData();
    assert(
      createRouteStrReqRes.res.getStatusCode() === 201 &&
        createdRouteStrData.success &&
        createdRouteStrData.data.code === 'TEST_STR_ROUTE',
      'Route creation accepts string-array stops format'
    );

    const createdRouteStops = await RouteStop.find({ routeId: createdRouteStrData.data.id }).sort({ stopOrder: 1 });
    assert(
      createdRouteStops.length === 3 &&
        createdRouteStops[0].stopName === 'Stop One' &&
        createdRouteStops[0].stopOrder === 1 &&
        createdRouteStops[2].stopName === 'Stop Three' &&
        createdRouteStops[2].stopOrder === 3,
      'String-array stops are correctly saved into RouteStop collection with sequential order'
    );

    // 5.2 Route creation with OBJECT-BASED stop format
    const createRouteObjReqRes = createMockReqRes({
      body: {
        code: 'TEST_OBJ_ROUTE',
        name: 'TEST Object Route',
        source: 'TEST_Start',
        destination: 'TEST_End',
        distanceKm: 80,
        durationMinutes: 90,
        stops: [
          { stopName: 'Obj Stop 1', stopOrder: 1, distanceFromSourceKm: 0 },
          { stopName: 'Obj Stop 2', stopOrder: 2, distanceFromSourceKm: 40 },
        ],
      },
    });
    await routeController.createRoute(createRouteObjReqRes.req, createRouteObjReqRes.res);
    assert(
      createRouteObjReqRes.res.getStatusCode() === 201 &&
        createRouteObjReqRes.res.getData().data.code === 'TEST_OBJ_ROUTE',
      'Route creation accepts object-based stop input without breaking'
    );

    // 5.3 Route Listing with Safarix Adapters
    const listRoutesReqRes = createMockReqRes();
    await routeController.listRoutes(listRoutesReqRes.req, listRoutesReqRes.res);
    const listRoutesData = listRoutesReqRes.res.getData();
    assert(
      listRoutesReqRes.res.getStatusCode() === 200 &&
        Array.isArray(listRoutesData.data) &&
        listRoutesData.data.some((r) => r.code === 'TEST_STR_ROUTE'),
      'Route listing returns adapted Safarix fields (code, name, stops, distance)'
    );

    // 5.4 Bus CRUD with Safarix Adapters
    const createBusReqRes = createMockReqRes({
      body: {
        number: 'TEST_SAFARIX_BUS',
        registration: 'TEST_REG_1234',
        name: 'TEST Super Express',
        type: 'AC Seater',
        seats: 44,
        status: 'Active',
        crowd: 'Low',
      },
    });
    await busController.createBus(createBusReqRes.req, createBusReqRes.res);
    const busCreatedData = createBusReqRes.res.getData();
    assert(
      createBusReqRes.res.getStatusCode() === 201 &&
        busCreatedData.data.number === 'TEST_SAFARIX_BUS' &&
        busCreatedData.data.status === 'Active',
      'Bus creation accepts Safarix field names (number, registration, type, seats, crowd)'
    );

    const busUpdateReqRes = createMockReqRes({
      params: { id: busCreatedData.data.id },
      body: { status: 'Maintenance', crowd: 'High' },
    });
    await busController.updateBus(busUpdateReqRes.req, busUpdateReqRes.res);
    assert(
      busUpdateReqRes.res.getStatusCode() === 200 &&
        busUpdateReqRes.res.getData().data.status === 'Maintenance',
      'Bus update adapts status and crowd attributes'
    );

    // 5.5 Schedule CRUD with Safarix Adapters
    const createSchedReqRes = createMockReqRes({
      body: {
        bus: 'TEST_SAFARIX_BUS',
        route: 'TEST String Route',
        date: '2026-10-15',
        departure: '09:00',
        arrival: '11:30',
        fare: '₹350',
        totalSeats: 44,
        availableSeats: 44,
      },
    });
    await scheduleController.createSchedule(createSchedReqRes.req, createSchedReqRes.res);
    const schedCreatedData = createSchedReqRes.res.getData();
    assert(
      createSchedReqRes.res.getStatusCode() === 201 &&
        schedCreatedData.data.fare === '₹350' &&
        schedCreatedData.data.bus === 'TEST_SAFARIX_BUS',
      'Schedule creation accepts Safarix fields and resolves bus/route references'
    );

    // ------------------------------------------------------------------
    // CLEANUP & SUMMARY
    // ------------------------------------------------------------------
    console.log('\n--- Cleaning up test artifacts ---');
    await cleanupTestRecords();
    console.log('Test artifacts removed.');

    console.log('\n======================================================');
    console.log(` INTEGRATION TEST SUMMARY: ${passedTests} PASSED, ${failedTests} FAILED`);
    console.log('======================================================\n');

    await mongoose.disconnect();
    process.exit(failedTests === 0 ? 0 : 1);
  } catch (error) {
    console.error('\n❌ Unexpected error during validation:', error);
    await cleanupTestRecords();
    await mongoose.disconnect();
    process.exit(1);
  }
}

runValidation();
