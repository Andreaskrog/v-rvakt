declare namespace Cloudflare {
  interface Env {
    VAERVAKT_STAGE?: "test" | "production";
    VAERVAKT_DRIFT_USERNAME?: string;
    VAERVAKT_AI_MODEL?: string;
    AI?: { run(model:string, input:unknown):Promise<unknown> };
    DB?: D1Database;
    DISPATCH_ADMIN_EMAILS?: string;
    DRIFT_SETUP_OWNER_EMAIL?: string;
    CUSTOMER_RATE_SECRET?: string;
    DRIFT_SETUP_TOKEN_DIGEST?: string;
    DRIFT_SETUP_TOKEN_EXPIRES?: string;
    AUTOREG_BRIDGE_SECRET?: string;
    DRIFT_SMS_ENABLED?: string;
    CUSTOMER_SMS_ENABLED?: string;
    TWILIO_ACCOUNT_SID?: string;
    TWILIO_API_KEY_SID?: string;
    TWILIO_API_KEY_SECRET?: string;
    TWILIO_MESSAGING_SERVICE_SID?: string;
    BUCKET?: R2Bucket;
    VIPPS_ENVIRONMENT?: string;
    VIPPS_CLIENT_ID?: string;
    VIPPS_CLIENT_SECRET?: string;
    VIPPS_SUBSCRIPTION_KEY?: string;
    VIPPS_MSN?: string;
    VIPPS_MERCHANT_NAME?: string;
    VIPPS_SITE_ORIGIN?: string;
    VIPPS_LIVE_ENABLED?: string;
    VIPPS_WEBHOOK_SECRET?: string;
    VIPPS_WEBHOOK_URL?: string;
  }
}
