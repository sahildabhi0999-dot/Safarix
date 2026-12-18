import CountUp from "react-countup";

export default function StatisticCard({ value, suffix = "", label }) {
  return (
    <div className="flex flex-col gap-1.5 px-5 py-5 first:pl-0 sm:py-0">
      <span className="font-mono text-4xl sm:text-5xl font-medium tracking-tight text-paper tnum">
        <CountUp end={value} duration={1.8} enableScrollSpy scrollSpyOnce />
        {suffix}
      </span>
      <span className="text-xs font-medium uppercase tracking-[0.1em] text-paper/55">{label}</span>
    </div>
  );
}
