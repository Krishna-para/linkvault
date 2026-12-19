process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/linkvault_test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret';
