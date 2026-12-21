// Shell regression fixture. Live infrastructure has a separate required integration suite.
import { listen } from '../apps/api/dist/main.js';
await listen(4000);
