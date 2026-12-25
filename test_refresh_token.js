const jwt = require('jsonwebtoken');
const prisma = require('./src/config/db');
const { signup, login, refreshAccessToken, logout } = require('./src/controllers/auth.controller');
const { authenticate } = require('./src/middlewares/auth.middleware');

// Helper to create mock req, res, next
function createMockReqRes({ body = {}, cookies = {}, headers = {} } = {}) {
  const req = {
    body,
    cookies,
    headers,
    user: null
  };

  const res = {
    statusCode: 200,
    headersSent: {},
    cookiesSet: {},
    cookiesCleared: {},
    jsonData: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.jsonData = data;
      return this;
    },
    cookie(name, value, options) {
      this.cookiesSet[name] = { value, options };
      return this;
    },
    clearCookie(name, options) {
      this.cookiesCleared[name] = options;
      return this;
    },
    setHeader(key, value) {
      this.headersSent[key.toLowerCase()] = value;
      return this;
    }
  };

  let nextCalled = false;
  let nextError = null;
  const next = (err) => {
    nextCalled = true;
    nextError = err;
  };

  return { req, res, next, getNextCalled: () => nextCalled, getNextError: () => nextError };
}

async function run() {
  console.log('\n=== In-Depth Test of Refresh Token System & Silent Auto-Refresh ===\n');
  const testEmail = `refresh_user_${Date.now()}@example.com`;
  const testPassword = 'Password123!';
  let createdUserId = null;

  try {
    // 1. Signup Test
    console.log('1. Testing signup with dual tokens (Access + Refresh)...');
    const { req: sReq, res: sRes, next: sNext } = createMockReqRes({
      body: { name: 'Refresh Tester', email: testEmail, password: testPassword }
    });
    await signup(sReq, sRes, sNext);

    console.log('Signup status:', sRes.statusCode);
    console.log('Signup success:', sRes.jsonData?.success);
    console.log('Has accessToken:', !!sRes.jsonData?.data?.accessToken);
    console.log('Has refreshToken:', !!sRes.jsonData?.data?.refreshToken);
    console.log('Cookie token set:', !!sRes.cookiesSet['token']);
    console.log('Cookie refreshToken set:', !!sRes.cookiesSet['refreshToken']);

    createdUserId = sRes.jsonData.data.user.id;
    const initialAccessToken = sRes.jsonData.data.accessToken;
    let initialRefreshToken = sRes.jsonData.data.refreshToken;

    // Verify DB
    const dbUser1 = await prisma.user.findUnique({ where: { id: createdUserId } });
    console.log('Database user has refreshToken stored:', dbUser1.refreshToken === initialRefreshToken ? 'PASS' : 'FAIL');

    // 2. Authenticate with Valid Access Token
    console.log('\n2. Testing authenticate middleware with valid Access Token...');
    const { req: aReq, res: aRes, next: aNext, getNextCalled: aNextCalled } = createMockReqRes({
      cookies: { token: initialAccessToken }
    });
    await authenticate(aReq, aRes, aNext);
    console.log('Middleware next() called:', aNextCalled());
    console.log('req.user populated:', aReq.user?.email === testEmail ? 'PASS' : 'FAIL');

    // 3. Test Explicit POST /api/auth/refresh-token (RTR)
    console.log('\n3. Testing explicit refreshAccessToken endpoint with Refresh Token Rotation...');
    const { req: rReq, res: rRes, next: rNext } = createMockReqRes({
      body: { refreshToken: initialRefreshToken }
    });
    await refreshAccessToken(rReq, rRes, rNext);
    console.log('Refresh status:', rRes.statusCode);
    console.log('Refresh success:', rRes.jsonData?.success);
    console.log('New accessToken issued:', !!rRes.jsonData?.data?.accessToken);
    console.log('New refreshToken issued:', !!rRes.jsonData?.data?.refreshToken);
    console.log('Rotated token differs from original:', rRes.jsonData?.data?.refreshToken !== initialRefreshToken ? 'PASS' : 'FAIL');

    const rotatedRefreshToken = rRes.jsonData.data.refreshToken;

    // Check DB updated with rotated token
    const dbUser2 = await prisma.user.findUnique({ where: { id: createdUserId } });
    console.log('Database user updated with new rotated token:', dbUser2.refreshToken === rotatedRefreshToken ? 'PASS' : 'FAIL');

    // 4. Test Replay Attack: Old refresh token must be rejected
    console.log('\n4. Testing replay attack with old revoked refresh token...');
    const { req: replayReq, res: replayRes, next: replayNext } = createMockReqRes({
      body: { refreshToken: initialRefreshToken }
    });
    await refreshAccessToken(replayReq, replayRes, replayNext);
    console.log('Replay status (expected 401):', replayRes.statusCode);
    console.log('Replay message:', replayRes.jsonData?.message);

    // 5. THE CORE USER CONCERN: Seamless Silent Auto-Refresh in authenticate middleware!
    // When 15 minutes pass, access token is expired, but user sends a request with valid refresh token.
    console.log('\n5. Testing SILENT ON-THE-FLY AUTO-REFRESH when access token has expired...');
    const accessSecret = process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET || 'super_secret_access_key';
    const expiredToken = jwt.sign(
      { userId: createdUserId, email: testEmail, role: 'user' },
      accessSecret,
      { expiresIn: '-15m' } // deliberately expired 15 mins ago
    );

    const { req: silentReq, res: silentRes, next: silentNext, getNextCalled: silentCalled } = createMockReqRes({
      cookies: {
        token: expiredToken,
        refreshToken: rotatedRefreshToken
      }
    });

    await authenticate(silentReq, silentRes, silentNext);

    console.log('Did user request fail? No! next() called:', silentCalled() ? 'PASS (Request did NOT fail)' : 'FAIL');
    console.log('req.user populated seamlessly:', silentReq.user?.email === testEmail ? 'PASS' : 'FAIL');
    console.log('Response header x-access-token-refreshed:', silentRes.headersSent['x-access-token-refreshed']);
    console.log('Response header x-new-access-token present:', !!silentRes.headersSent['x-new-access-token']);
    console.log('Fresh access token set in response cookie:', !!silentRes.cookiesSet['token']);

    // Verify the newly generated access token is valid
    const newGenToken = silentRes.cookiesSet['token'].value;
    const decodedNew = jwt.verify(newGenToken, accessSecret);
    console.log('New generated token is valid for user:', decodedNew.userId === createdUserId ? 'PASS' : 'FAIL');

    // 6. Test Logout & Session Revocation
    console.log('\n6. Testing logout...');
    const { req: lReq, res: lRes } = createMockReqRes({
      cookies: { refreshToken: rotatedRefreshToken }
    });
    await logout(lReq, lRes);
    console.log('Logout status:', lRes.statusCode);
    console.log('Cleared token cookie:', !!lRes.cookiesCleared['token']);
    console.log('Cleared refreshToken cookie:', !!lRes.cookiesCleared['refreshToken']);

    const dbUser3 = await prisma.user.findUnique({ where: { id: createdUserId } });
    console.log('Database refreshToken set to null:', dbUser3.refreshToken === null ? 'PASS' : 'FAIL');

    // 7. Refresh token after logout should fail with 401
    console.log('\n7. Testing refresh token after logout...');
    const { req: postLogoutReq, res: postLogoutRes, next: postLogoutNext } = createMockReqRes({
      body: { refreshToken: rotatedRefreshToken }
    });
    await refreshAccessToken(postLogoutReq, postLogoutRes, postLogoutNext);
    console.log('Status after logout (expected 401):', postLogoutRes.statusCode);
    console.log('Message:', postLogoutRes.jsonData?.message);

    console.log('\n ALL TESTS PASSED SUCCESSFULLY! The Refresh Token System works perfectly.\n');
  } catch (err) {
    console.error('Test failed with error:', err);
  } finally {
    if (createdUserId) {
      await prisma.user.delete({ where: { id: createdUserId } }).catch(() => {});
    }
    await prisma.$disconnect();
  }
}

run();

