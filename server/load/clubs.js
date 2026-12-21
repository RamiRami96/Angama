import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000/v1';

export const options = {
  stages: [
    { duration: '10s', target: 20 },
    { duration: '30s', target: 20 },
    { duration: '5s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<300'],
  },
};

const json = { 'Content-Type': 'application/json' };

export function setup() {
  const user = { name: 'Load Host', email: `load-${Date.now()}@example.invalid`, password: 'password123', interests: ['English'] };
  const token = http.post(`${BASE_URL}/auth/register`, JSON.stringify(user), { headers: json }).json('token');
  const headers = { ...json, Authorization: `Bearer ${token}` };

  const club = http.post(`${BASE_URL}/clubs`, JSON.stringify({
    title: 'Load club', description: 'Practice together', type: 'speaking',
    startsAt: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
    durationMin: 60, seatsTotal: 5, language: 'English', place: 'Online', interests: ['English'],
  }), { headers });

  return { headers, clubId: club.json('id') };
}

export default function ({ headers, clubId }) {
  check(http.get(`${BASE_URL}/clubs`, { headers }), { 'list is 200': (res) => res.status === 200 });
  check(http.get(`${BASE_URL}/clubs/${clubId}`, { headers }), { 'club is 200': (res) => res.status === 200 });

  sleep(1);
}
