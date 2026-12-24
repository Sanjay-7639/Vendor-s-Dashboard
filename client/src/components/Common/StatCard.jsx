import { motion } from 'framer-motion';

export default function StatCard({ iconComponent, label, value, color, sub, delay }) {
  const Icon = iconComponent;
  return (
    <motion.div className="dairy-stat" initial={{opacity:0}} animate={{opacity:1}}
      transition={{duration:0.16, delay:Math.min(delay,0.12)}}>
      <div><span>{label}</span><i style={{'--ink':color}}><Icon size={17} aria-hidden="true"/></i></div>
      <strong>{value}</strong>
      <small>{sub}</small>
    </motion.div>
  );
}
