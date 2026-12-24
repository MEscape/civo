/**
 * The rules a form is checked against in the browser are the ones the server checks: the same
 * function reads the same input, so a message the form shows is the message the use case would
 * have refused with, at the same field. The server stays the boundary.
 *
 * Apart from `booking-constraints.ts`, which these functions read their bounds from.
 */
export { parseCoverage } from '../services/parse-coverage';
export { parseEmployeeCalendar } from '../services/parse-employee-calendar';
export { parseLocationInput } from '../services/parse-location-input';
export { parseResourceInput } from '../services/parse-resource-input';
export { parseServiceInput } from '../services/parse-service-input';
