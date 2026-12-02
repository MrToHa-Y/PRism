const PARTS = ["params", "query", "body"]

export function validate(schemas) {
  return (req, _res, next) => {
    const valid = {}
    for (const part of PARTS) {
      if (schemas[part]) {
        valid[part] = schemas[part].parse(req[part] ?? {})
      }
    }
    req.valid = valid
    next()
  }
}
