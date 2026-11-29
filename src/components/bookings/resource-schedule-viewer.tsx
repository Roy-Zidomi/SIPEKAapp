"use client";

import { useState } from "react";

import { ResourceWeekCalendar } from "@/components/bookings/resource-week-calendar";

type Resource = { id: string; name: string; building_name: string; capacity: number };

/** `initialResourceId` opens a given room first, for example from a room page or its QR code. */
export function ResourceScheduleViewer({ resources, initialResourceId }: { resources: Resource[]; initialResourceId?: string }) {
  const [resourceId, setResourceId] = useState(
    resources.some((resource) => resource.id === initialResourceId) ? initialResourceId! : resources[0]?.id ?? "",
  );
  if (!resources.length) return <p className="panel p-6 text-sm text-[var(--foreground-muted)]">Belum ada ruang yang dapat dipesan.</p>;
  return <div className="panel grid gap-5 p-5 sm:p-6">
    <div className="max-w-md">
      <label className="form-label" htmlFor="schedule-resource">Ruang atau laboratorium</label>
      <select className="form-control" id="schedule-resource" onChange={(event) => setResourceId(event.target.value)} value={resourceId}>
        {resources.map((resource) => <option key={resource.id} value={resource.id}>{resource.name} · {resource.building_name} · {resource.capacity} orang</option>)}
      </select>
    </div>
    <ResourceWeekCalendar resourceId={resourceId} />
  </div>;
}
