import { createApp } from "./app.js";
import { config } from "./config.js";

// Start the api
createApp().listen(config.port, () => {
  console.log(`api listening on http://localhost:${config.port}`);
});
