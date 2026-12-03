import '@testing-library/jest-dom/vitest';
// Recent Chrome / Samsung Internet return a Promise from scrollTo – mimic that so
// tests catch effects that accidentally return it as a "cleanup" function.
window.scrollTo = (() => Promise.resolve()) as unknown as typeof window.scrollTo;
