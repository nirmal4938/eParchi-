require("dotenv").config();

async function waitForServer(maxAttempts = 20) {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const response = await fetch("http://localhost:3000/api/health");
      if (response.ok) return;
    } catch (error) {
      // The server may still be starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("Server did not become ready.");
}

async function assertStatus(path, expectedStatus) {
  const response = await fetch(`http://localhost:3000${path}`, {
    headers: { "Content-Type": "application/json" },
  });
  if (response.status !== expectedStatus) {
    throw new Error(`${path} returned ${response.status}; expected ${expectedStatus}.`);
  }
  console.log(`PASS ${path} returned ${response.status}`);
}

(async () => {
  await waitForServer();
  await assertStatus("/api/superadmin/dashboard/overview", 401);
  await assertStatus("/api/superadmin/tenants", 401);
  await assertStatus("/api/superadmin/users", 401);
  await assertStatus("/api/superadmin/parchis", 401);
  await assertStatus("/api/superadmin/inventory", 401);
  console.log("Super Admin unauthenticated authorization checks passed.");
})().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
