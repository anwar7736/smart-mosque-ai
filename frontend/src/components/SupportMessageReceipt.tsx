export default function SupportMessageReceipt({isRead}: {isRead: boolean}) {
  return (
    <span
      role="img"
      aria-label={isRead ? 'দেখা হয়েছে' : 'পাঠানো হয়েছে'}
      title={isRead ? 'দেখা হয়েছে' : 'পাঠানো হয়েছে'}
      className={`support-messenger-receipt ${isRead ? 'is-read' : ''}`}
    >
      {isRead ? '✓✓' : '✓'}
    </span>
  );
}
