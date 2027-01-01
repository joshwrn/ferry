let lastJob: Promise<unknown> = Promise.resolve()

/** Runs a job after every job before it. Whatever writes book files is one, and so is a scan, so two of
 * them never work on the same file. A job looks at the disk after it starts, never before.
 *
 * Reading a cover for the page is not one. It changes nothing, and the covers would otherwise wait for a
 * long job. */
export const runJob = <TResult>(
  job: () => Promise<TResult>,
): Promise<TResult> => {
  const result = lastJob.then(job)
  // A job that fails tells its own caller, and the next one still runs.
  lastJob = result.catch(() => {})
  return result
}
