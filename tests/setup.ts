/** Tests never reach a real provider: sandbox-style credentials and a stand-in reply. */
process.env.SSLCOMMERZ_STORE_ID ||= "test";
process.env.SSLCOMMERZ_STORE_PASSWORD ||= "test";
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) =>
  String(input).includes("sslcommerz.com")
    ? new Response(JSON.stringify({ status: "SUCCESS", sessionkey: "TEST", GatewayPageURL: "https://sandbox.sslcommerz.com/test", APIConnect: "DONE", refund_ref_id: "R1", element: [] }))
    : realFetch(input, init);
