export default {
  // Keep integration tests from sharing the running development server's build directory.
  distDir: process.env.CALENDAR_TEST_DIST_DIR ?? '.next',
};
