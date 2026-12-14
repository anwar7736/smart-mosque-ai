import React, {Component, Fragment} from 'react';
import SideBar from '../components/SideBar';

class NotFoundPage extends Component {
    render() {
        return (
            <Fragment>
            	<SideBar title="৪০৪ পৃষ্ঠা খুঁজে পাওয়া যায়নি">
               		<h1 className="text-danger text-center">৪০৪ পৃষ্ঠা খুঁজে পাওয়া যায়নি</h1>
                </SideBar>
            </Fragment>
        );
    }
}

export default NotFoundPage;
