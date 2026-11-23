export function jobsConfig(workerName: string): {
  producers: { binding: string; queue: string }[];
  consumers: {
    queue: string;
    max_batch_size: number;
    max_batch_timeout: number;
    max_retries: number;
    retry_delay: number;
    dead_letter_queue: string;
  }[];
};
