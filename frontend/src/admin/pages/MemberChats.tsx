import SideBar from '../components/SideBar';
import SupportChat from '../../components/SupportChat';

export default function MemberChats() {
  return (
    <SideBar title="সদস্য বার্তা">
      <SupportChat panel="tenant-admin" />
    </SideBar>
  );
}
