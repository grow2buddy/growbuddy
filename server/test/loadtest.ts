import autocannon from 'autocannon'

const url = process.env.LOADTEST_URL || 'http://127.0.0.1:8787/health'

const instance = autocannon(
  {
    url,
    connections: Number(process.env.LOADTEST_CONNECTIONS || 100),
    duration: Number(process.env.LOADTEST_SECONDS || 10)
  },
  (error, result) => {
    if (error) {
      console.error(error)
      process.exit(1)
    }
    console.log(autocannon.printResult(result))
  }
)

autocannon.track(instance, { renderProgressBar: true })
