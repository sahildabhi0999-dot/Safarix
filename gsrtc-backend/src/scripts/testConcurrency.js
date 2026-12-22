console.error('Disabled safely: the former concurrency test wrote seat records and synchronized indexes on the configured MongoDB database. Use only a newly designed isolated test harness; this command never connects to MongoDB.');
process.exitCode = 1;
