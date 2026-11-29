import React from 'react';
import { realRowTime } from '../../utils/coordinator';

/** A row's time on the clinic clock, with the day underneath when it is not today ("Yesterday", "25 Sep"). */
export const RowTime: React.FC<{ iso: string; className: string; tip?: string }> = ({ iso, className, tip }) => {
  const { time, day } = realRowTime(iso);
  return (
    <span className={`row-time ${className}`} data-tip={tip}>
      <span>{time}</span>
      {day && <span className="row-time-day">{day}</span>}
    </span>
  );
};
