export function jobsConfig(workerName) {
  if (!/^[a-z0-9-]{1,55}$/.test(workerName)) throw new Error("Invalid jobs Worker name");
  return {
    producers: [{ binding: "JOBS", queue: `${workerName}-jobs` }],
    consumers: [
      {
        queue: `${workerName}-jobs`,
        max_batch_size: 5,
        max_batch_timeout: 1,
        max_retries: 5,
        retry_delay: 30,
        dead_letter_queue: `${workerName}-jobs-dlq`,
      },
    ],
  };
}
