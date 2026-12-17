import type { ActorId, TenantId } from '@modules/auth';

import type { ChangeActor } from '../models/bookable-service';
import type { ManagerChangePart } from '../models/employee-calendar';
import type {
  BookableResourceId,
  BookableServiceId,
  BookingId,
  BookingLocationId,
  WebsiteId,
} from '../models/ids';

export type BookingEvent =
  | {
      readonly type: 'booking.held';
      readonly tenantId: TenantId;
      readonly websiteId: WebsiteId;
      readonly bookingId: BookingId;
      readonly serviceId: BookableServiceId;
    }
  | {
      readonly type: 'booking.hold_released';
      readonly tenantId: TenantId;
      readonly websiteId: WebsiteId;
      readonly bookingId: BookingId;
      readonly serviceId: BookableServiceId;
    }
  | {
      readonly type: 'booking.confirmed';
      readonly actorId?: ActorId;
      readonly tenantId: TenantId;
      readonly websiteId: WebsiteId;
      readonly bookingId: BookingId;
      readonly serviceId: BookableServiceId;
    }
  | {
      readonly type: 'booking.cancelled';
      readonly actorId?: ActorId;
      readonly tenantId: TenantId;
      readonly websiteId: WebsiteId;
      readonly bookingId: BookingId;
      readonly serviceId: BookableServiceId;
      readonly by: ChangeActor;
    }
  | {
      readonly type: 'booking.rescheduled';
      readonly actorId?: ActorId;
      readonly tenantId: TenantId;
      readonly websiteId: WebsiteId;
      readonly bookingId: BookingId;
      readonly serviceId: BookableServiceId;
      readonly by: ChangeActor;
    }
  | {
      readonly type: 'booking.assigned';
      readonly actorId: ActorId;
      readonly tenantId: TenantId;
      readonly websiteId: WebsiteId;
      readonly bookingId: BookingId;
      readonly serviceId: BookableServiceId;
      readonly resourceId: BookableResourceId;
      readonly how: 'claim' | 'assign';
    }
  | {
      readonly type: 'booking.unassigned';
      readonly actorId: ActorId;
      readonly tenantId: TenantId;
      readonly websiteId: WebsiteId;
      readonly bookingId: BookingId;
      readonly serviceId: BookableServiceId;
      readonly resourceId: BookableResourceId;
    }
  | {
      readonly type: 'booking.completed';
      readonly actorId: ActorId;
      readonly tenantId: TenantId;
      readonly websiteId: WebsiteId;
      readonly bookingId: BookingId;
      readonly serviceId: BookableServiceId;
    }
  | {
      readonly type: 'booking.no_show';
      readonly actorId: ActorId;
      readonly tenantId: TenantId;
      readonly websiteId: WebsiteId;
      readonly bookingId: BookingId;
      readonly serviceId: BookableServiceId;
    }
  | {
      readonly type: 'booking.location_created';
      readonly actorId: ActorId;
      readonly tenantId: TenantId;
      readonly websiteId: WebsiteId;
      readonly locationId: BookingLocationId;
    }
  | {
      readonly type: 'booking.location_updated';
      readonly actorId: ActorId;
      readonly tenantId: TenantId;
      readonly websiteId: WebsiteId;
      readonly locationId: BookingLocationId;
      readonly sections: ReadonlyArray<'details' | 'hours' | 'status'>;
      readonly leftOpen: number;
    }
  | {
      readonly type: 'booking.service_created';
      readonly actorId: ActorId;
      readonly tenantId: TenantId;
      readonly websiteId: WebsiteId;
      readonly serviceId: BookableServiceId;
      readonly locationId: BookingLocationId;
    }
  | {
      readonly type: 'booking.service_updated';
      readonly actorId: ActorId;
      readonly tenantId: TenantId;
      readonly websiteId: WebsiteId;
      readonly serviceId: BookableServiceId;
      readonly locationId: BookingLocationId;
      readonly parts: ReadonlyArray<'shared' | 'local'>;
    }
  | {
      readonly type: 'booking.service_adopted';
      readonly actorId: ActorId;
      readonly tenantId: TenantId;
      readonly websiteId: WebsiteId;
      readonly serviceId: BookableServiceId;
      readonly locationId: BookingLocationId;
      readonly how: 'copy' | 'link';
    }
  | {
      readonly type: 'booking.service_deactivated';
      readonly actorId: ActorId;
      readonly tenantId: TenantId;
      readonly websiteId: WebsiteId;
      readonly serviceId: BookableServiceId;
      readonly locationId: BookingLocationId;
      readonly scope: 'location' | 'all';
      readonly cancelled: number;
      readonly leftOpen: number;
    }
  | {
      readonly type: 'booking.service_reactivated';
      readonly actorId: ActorId;
      readonly tenantId: TenantId;
      readonly websiteId: WebsiteId;
      readonly serviceId: BookableServiceId;
      readonly locationId: BookingLocationId;
      readonly scope: 'location' | 'all';
    }
  | {
      readonly type: 'booking.resource_created';
      readonly actorId: ActorId;
      readonly tenantId: TenantId;
      readonly websiteId: WebsiteId;
      readonly resourceId: BookableResourceId;
      readonly locationId: BookingLocationId;
    }
  | {
      readonly type: 'booking.resource_updated';
      readonly actorId: ActorId;
      readonly tenantId: TenantId;
      readonly websiteId: WebsiteId;
      readonly resourceId: BookableResourceId;
      readonly locationId: BookingLocationId;
      readonly sections: ReadonlyArray<'details' | 'availability'>;
      readonly leftOpen: number;
    }
  | {
      readonly type: 'booking.team_member_set_up';
      readonly actorId: ActorId;
      readonly tenantId: TenantId;
      readonly websiteId: WebsiteId;
      readonly resourceId: BookableResourceId;
      readonly locationId: BookingLocationId;
      readonly memberId: ActorId;
    }
  | {
      readonly type: 'booking.team_member_updated';
      readonly actorId: ActorId;
      readonly tenantId: TenantId;
      readonly websiteId: WebsiteId;
      readonly resourceId: BookableResourceId;
      readonly locationId: BookingLocationId;
      readonly memberId: ActorId;
      readonly parts: readonly ManagerChangePart[];
      readonly leftOpen: number;
    }
  | {
      readonly type: 'booking.team_member_removed';
      readonly actorId: ActorId;
      readonly tenantId: TenantId;
      readonly websiteId: WebsiteId;
      readonly resourceId: BookableResourceId;
      readonly locationId: BookingLocationId;
      readonly memberId: ActorId;
      readonly leftOpen: number;
    }
  | {
      readonly type: 'booking.team_member_moved';
      readonly actorId: ActorId;
      readonly tenantId: TenantId;
      readonly websiteId: WebsiteId;
      /** The calendar deactivated at the previous location. */
      readonly resourceId: BookableResourceId;
      /** The new calendar created at the destination location. */
      readonly newResourceId: BookableResourceId;
      readonly locationId: BookingLocationId;
      readonly memberId: ActorId;
      readonly leftOpen: number;
    }
  | {
      readonly type: 'booking.preferences_saved';
      readonly actorId: ActorId;
      readonly tenantId: TenantId;
      readonly websiteId: WebsiteId;
      readonly resourceId: BookableResourceId;
    }
  | {
      readonly type: 'booking.conflict_detected';
      readonly tenantId: TenantId;
      readonly websiteId: WebsiteId;
      readonly serviceId: BookableServiceId;
      readonly stage:
        'hold' | 'confirm' | 'create' | 'reschedule' | 'assign' | 'cancel' | 'complete';
      readonly errorCode: string;
    };

export interface BookingAuditLog {
  record(event: BookingEvent): void;
}
