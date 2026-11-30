# Auth Testing Playbook (SNM3DPRINTING)

Two auth methods share the `users` collection (custom `user_id` field, `_id` never exposed).

## JWT email/password
curl -c cookies.txt -X POST $API/api/auth/login -H "Content-Type: application/json" -d '{"email":"admin@snm3dprinting.com","password":"Admin@3D2026"}'
curl -b cookies.txt $API/api/auth/me
Sets httpOnly cookies access_token + refresh_token. bcrypt hashes start with $2b$. 5 failed logins => 15 min lockout (login_attempts).

## Emergent Google auth (simulate)
mongosh --eval "
use('test_database');
var userId = 'test-user-' + Date.now();
var sessionToken = 'test_session_' + Date.now();
db.users.insertOne({user_id: userId, email: 'test.user.' + Date.now() + '@example.com', name: 'Test User', role: 'customer', created_at: new Date()});
db.user_sessions.insertOne({user_id: userId, session_token: sessionToken, expires_at: new Date(Date.now() + 7*24*60*60*1000), created_at: new Date()});
print('Session token: ' + sessionToken);
"
curl $API/api/auth/me -H "Authorization: Bearer <token>"
Browser: add cookie session_token (httpOnly, secure, sameSite None) for the preview domain.
