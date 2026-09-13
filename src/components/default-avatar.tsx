export function DefaultAvatar({
  gender,
  className = "size-full",
}: {
  gender: string | null;
  className?: string;
}) {
  const female = gender === "female";
  return (
    <svg
      viewBox="0 0 120 120"
      role="img"
      aria-label={`${female ? "Female" : "Male"} default avatar`}
      className={className}
    >
      <circle cx="60" cy="60" r="60" fill={female ? "#f2d5d0" : "#dce4d1"} />
      <circle cx="60" cy="47" r="23" fill="#f3c7a9" />
      <path
        d={
          female
            ? "M34 48c0-22 12-34 27-34 18 0 29 13 27 37-7-8-14-13-26-13-10 0-19 4-28 10Z"
            : "M34 48c1-24 13-35 28-35 16 0 26 10 27 31-8-8-16-12-28-12-10 0-19 6-27 16Z"
        }
        fill={female ? "#5b493f" : "#4c433f"}
      />
      <path d="M31 104c5-22 16-32 29-32s24 10 29 32Z" fill={female ? "#b9857b" : "#6f7b68"} />
      <circle cx="52" cy="49" r="2" fill="#4c433f" />
      <circle cx="68" cy="49" r="2" fill="#4c433f" />
      <path
        d="M55 60c3 2 7 2 10 0"
        fill="none"
        stroke="#8d5f51"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
