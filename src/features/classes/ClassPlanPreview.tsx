const classActivities = [
  "Concept review",
  "Revision problems",
  "Challenge problems",
  "Review and next steps",
];

export function ClassPlanPreview() {
  return <ol className="v2-plan-steps">
    {classActivities.map(activity => <li key={activity}>{activity}</li>)}
  </ol>;
}
