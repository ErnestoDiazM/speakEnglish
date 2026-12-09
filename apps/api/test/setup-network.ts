import nock from 'nock';

// Guarantees tests never reach a real LLM provider: only loopback traffic is allowed.
nock.disableNetConnect();
nock.enableNetConnect(/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/);
