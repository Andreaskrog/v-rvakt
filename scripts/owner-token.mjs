import {createHash,randomBytes} from "node:crypto";
const token=randomBytes(32).toString("hex");
console.log("Personlig engangskode (ikke legg i Git, Slack eller testlogger):",token);
console.log("DRIFT_SETUP_TOKEN_DIGEST="+createHash("sha256").update(token).digest("hex"));
console.log("DRIFT_SETUP_TOKEN_EXPIRES="+(Date.now()+30*60_000));
