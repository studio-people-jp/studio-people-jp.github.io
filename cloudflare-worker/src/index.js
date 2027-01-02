export default {
  async fetch(request) {
    const url = new URL(request.url);

    if (url.pathname === "/health" && request.method === "GET") {
      return Response.json({
        ok: true,
        service: "studio-people-intelligence",
        mode: "health-check-only",
        timestamp: new Date().toISOString()
      });
    }

    return Response.json({
      service: "studio-people-intelligence",
      status: "running",
      message: "Health-check-only deployment. No repository files are read or modified."
    }, { status: 200 });
  }
};
