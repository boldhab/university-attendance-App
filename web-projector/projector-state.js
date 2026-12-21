const payloadPattern =
  /^ATTENDIFY2\.[A-Za-z0-9][A-Za-z0-9_-]{0,127}\.([1-9][0-9]{0,9})\.[A-Za-z0-9_-]{32}$/;

export function projectionSnapshot(data, started, received) {
  const {
    qrPayload,
    generation,
    serverTime,
    sessionStartedAt,
    sessionExpiresAt,
    credentialExpiresAt,
    projectionExpiresAt,
    nextRefreshAt,
  } = data;
  const times = [
    serverTime,
    sessionStartedAt,
    sessionExpiresAt,
    credentialExpiresAt,
    projectionExpiresAt,
    nextRefreshAt,
  ];
  if (
    !times.every((value) => Number.isSafeInteger(value) && value > 0) ||
    typeof qrPayload !== "string" ||
    Number(payloadPattern.exec(qrPayload)?.[1]) !== generation ||
    generation > 2_147_483_647 ||
    received < started ||
    sessionStartedAt > serverTime ||
    sessionExpiresAt <= serverTime ||
    credentialExpiresAt > Math.min(serverTime + 45_000, sessionExpiresAt) ||
    nextRefreshAt <= serverTime ||
    nextRefreshAt > Math.min(credentialExpiresAt, serverTime + 5_000) ||
    projectionExpiresAt <= serverTime ||
    projectionExpiresAt > sessionExpiresAt
  ) {
    throw new Error("Invalid projector response");
  }
  const deadline = (time) => started + time - serverTime;
  return {
    payload: qrPayload,
    sessionDeadline: deadline(sessionExpiresAt),
    credentialDeadline: deadline(credentialExpiresAt),
    projectionDeadline: deadline(projectionExpiresAt),
    staleDeadline: started + 10_000,
    nextRefresh: deadline(nextRefreshAt),
    course: [data.courseCode, data.courseName]
      .filter((value) => typeof value === "string" && value.trim())
      .join(" · "),
    section: typeof data.sectionName === "string" ? data.sectionName : "",
    syncedAt: serverTime,
  };
}

export function projectionValidity(snapshot, time) {
  if (time >= snapshot.sessionDeadline) return "session_expired";
  if (time >= snapshot.projectionDeadline) return "projection_expired";
  if (time >= snapshot.credentialDeadline) return "credential_expired";
  if (time >= snapshot.staleDeadline) return "connection_unavailable";
  return "active";
}

export function countdown(deadline, time) {
  const seconds = Math.max(0, Math.ceil((deadline - time) / 1_000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
