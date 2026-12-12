# Development checks

Use a Node.js version supported by package.json (currently Node.js 22.19 or newer).

```sh
npm ci
npm test
npm run check
npm run test:integration
```

npm test runs the adapter behavior tests and the ioBroker package-file checks.
The adapter lifecycle tests replace the ioBroker adapter and HTTP client with
stubs. Unexpected adapter HTTP requests fail the tests. Translation helper tests
use stubbed HTTP responses. No StarLine account or vehicle is needed.

The integration test starts a temporary ioBroker controller and adapter using
the default empty configuration. It checks startup and shutdown, without real
StarLine credentials. A successful integration test does not verify cloud login,
vehicle data, or command execution.

npm run check checks the Node.js adapter and helpers, then the test code.
Browser-only admin and VIS widget code is outside the Node.js type-check project.

npm run lint still checks the entire existing source tree. There are pre-existing
lint errors in main.js and the legacy VIS widget; these have not been disabled.
For the test foundation and helper changes, run:

```sh
npx eslint main.test.js lib/tools.js lib/tools.test.js test
```

When adding the Open API client, add accompanying behavior tests using anonymized
fixtures and stubbed HTTP responses. Keep live account tests separate from these
automated checks.
