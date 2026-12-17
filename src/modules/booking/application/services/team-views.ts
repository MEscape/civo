import type { ActorId } from '@modules/auth';

import { blocksOf, ownWeekOf } from '../../domain/models/resource-availability';
import { WEEKDAYS } from '../../domain/scheduling/weekly-hours';
import { instantToDate } from '../../domain/time/instant';
import { formatLocalDate } from '../../domain/time/local-date';

import { toDayInput } from './location-views';

import type { PlaceOption } from './team-access';
import type { BookingLocationId } from '../../domain/models/ids';
import type { ResourceBlock } from '../../domain/models/resource-availability';
import type { StoredLocation } from '../../domain/ports/location-admin.repository';
import type { StoredEmployee } from '../../domain/ports/team.repository';
import type { WeeklyHours } from '../../domain/scheduling/weekly-hours';
import type {
  CoverageView,
  TeamMemberSummaryView,
  TeamMemberView,
  TeamVisitorView,
} from '../contracts/team-views';

export function weekOf(employee: StoredEmployee, location: StoredLocation): WeeklyHours {
  return ownWeekOf(employee.availability) ?? location.openingHours.weekly;
}

export function absencesOf(employee: StoredEmployee): ResourceBlock[] {
  return blocksOf(employee.availability);
}

function coverageViews(employee: StoredEmployee, places: readonly PlaceOption[]): CoverageView[] {
  const names = new Map<BookingLocationId, string>(places.map(({ id, name }) => [id, name]));
  return employee.coverage.map((spell) => ({
    locationId: spell.locationId,
    locationName: names.get(spell.locationId) ?? spell.locationId,
    from: formatLocalDate(spell.from),
    to: formatLocalDate(spell.to),
  }));
}

export function visitorsOf(
  visiting: readonly StoredEmployee[],
  context: {
    readonly here: BookingLocationId;
    readonly names: ReadonlyMap<ActorId, string>;
    readonly places: readonly PlaceOption[];
  },
): TeamVisitorView[] {
  const homes = new Map<BookingLocationId, PlaceOption>(
    context.places.map((place) => [place.id, place]),
  );
  return visiting
    .flatMap((employee) =>
      employee.coverage
        .filter((spell) => spell.locationId === context.here)
        .map((spell) => ({
          id: employee.id,
          name: context.names.get(employee.actorId) ?? employee.name,
          home: homes.get(employee.locationId) ?? { id: employee.locationId, name: '' },
          from: formatLocalDate(spell.from),
          to: formatLocalDate(spell.to),
        })),
    )
    .sort((a, b) => a.from.localeCompare(b.from) || a.name.localeCompare(b.name));
}

const toWeekInput = (week: WeeklyHours) => WEEKDAYS.map((weekday) => toDayInput(week[weekday]));

export function toTeamMemberSummary(
  employee: StoredEmployee,
  context: {
    readonly location: StoredLocation;
    readonly name: string | undefined;
    readonly places?: readonly PlaceOption[];
  },
): TeamMemberSummaryView {
  const { location, name, places = [] } = context;
  return {
    id: employee.id,
    name: name ?? employee.name,
    weekly: toWeekInput(weekOf(employee, location)),
    absences: absencesOf(employee).map(({ from, to }) => ({
      from: formatLocalDate(from),
      to: formatLocalDate(to),
    })),
    coverage: coverageViews(employee, places),
    qualifications: [...employee.skills],
    version: instantToDate(employee.updatedAt).toISOString(),
  };
}

export function toTeamMemberView(
  employee: StoredEmployee,
  context: {
    readonly websiteId: string;
    readonly location: StoredLocation;
    readonly name: string | undefined;
    readonly knownQualifications: readonly string[];
    readonly places: readonly PlaceOption[];
  },
): TeamMemberView {
  const { location } = context;
  return {
    ...toTeamMemberSummary(employee, {
      location,
      name: context.name,
      places: context.places,
    }),
    websiteId: context.websiteId,
    location: { id: location.id, name: location.name },
    coverageChoices: context.places.filter(({ id }) => id !== location.id),
    locationWeekly: toWeekInput(location.openingHours.weekly),
    knownQualifications: context.knownQualifications,
  };
}
