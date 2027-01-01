import { describe, expect, it } from 'vitest';
import { resolveApiLocation, resolveOwnedAssetUrl } from './apiLocation';

describe('website API routing', () => {
  for (const hostname of ['studybirds.net', 'www.studybirds.net', 'study-birds-sa7r.vercel.app']) {
    it(`keeps ${hostname} requests on the visitor's own website origin`, () => {
      const browser = { hostname, origin: `https://${hostname}` };
      expect(resolveApiLocation('https://study-birds1.onrender.com/api', browser)).toBe(`${browser.origin}/api`);
      expect(resolveApiLocation(undefined, browser)).toBe(`${browser.origin}/api`);
    });
  }
  it('retains local API overrides and the existing static mirror configuration', () => {
    expect(resolveApiLocation(undefined, { hostname: 'localhost', origin: 'http://localhost:5173' })).toBe('http://localhost:5000/api');
    expect(resolveApiLocation('http://localhost:6000/api/', { hostname: 'localhost', origin: 'http://localhost:5173' })).toBe('http://localhost:6000/api');
    expect(resolveApiLocation('https://study-birds1.onrender.com/api', { hostname: 'study-birds.onrender.com', origin: 'https://study-birds.onrender.com' })).toBe('https://study-birds1.onrender.com/api');
  });
  it('routes existing uploaded images through the public domain without changing external image providers', () => {
    expect(resolveOwnedAssetUrl('https://study-birds1.onrender.com/uploads/logo.png?v=2', 'https://studybirds.net')).toBe('https://studybirds.net/uploads/logo.png?v=2');
    expect(resolveOwnedAssetUrl('https://res.cloudinary.com/example/image.png', 'https://studybirds.net')).toBe('https://res.cloudinary.com/example/image.png');
    expect(resolveOwnedAssetUrl('https://study-birds1.onrender.com.example.org/uploads/logo.png', 'https://studybirds.net')).toBe('https://study-birds1.onrender.com.example.org/uploads/logo.png');
  });
});
