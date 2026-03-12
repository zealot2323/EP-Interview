import axios from "axios";
import dotenv from "dotenv";
dotenv.config();

//TODO add gitignore

const API_KEY = process.env.API_KEY;
const SITE = process.env.SITE;
const ORG_ID = process.env.ORG_ID;
const ADMIN_API_KEY = process.env.ADMIN_API_KEY;
const EMAIL = process.env.EMAIL;
const DIRECTORY_ID = process.env.DIRECTORY_ID;
const users = [
    {
        "email": "admin1@example.com",
        "role": "admin"
    },
    {
        "email": "user1@example.com",
        "role": "user"
    },
    {
        "email": "user2@example.com",
        "role": "user"
    },
        {
        "email": "user3@example.com",
        "role": "user"
    },
        {
        "email": "user4@example.com",
        "role": "user"
    },
];
//Encoding from Confluence API docs
const encodedCreds = Buffer.from(`${EMAIL}:${API_KEY}`).toString('base64');
const groupName = "confluence-userRole-users";
const restrictedSpaceName = "Restricted Space";
const collaboratorSpaceName = "Collaborator Space";
const spaceAdminRole = "6820786b-b8db-4102-b789-dcb45cba7c83";
const spaceUserRole = "0c103ff5-44d0-4b2a-b80d-8690442c95f0";
const spaceReadOnlyRole = "431e8e3e-ebb7-49c3-b3f2-9e5af7ebfafe";

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
};

async function getWorkspaceId() {

    try {
        const response = await axios.post( `https://api.atlassian.com/admin/v2/orgs/${ORG_ID}/workspaces`,
            {},
            {
                headers: {
                Authorization: `Bearer ${ADMIN_API_KEY}`,
                Accept: "application/json",
                "Content-Type": "application/json"
                }
            }
        );
        return response.data.data;
    } catch (error) {
        //ChatGPT provided all error handling in API calls
        console.error(error.response?.data || error);
    }
};

async function createGroup(name) {

    try {
        const response = await axios.post( `https://api.atlassian.com/admin/v2/orgs/${ORG_ID}/directories/${DIRECTORY_ID}/groups`,
            {
                name
            },
            {
                headers: {
                Authorization: `Bearer ${ADMIN_API_KEY}`,
                Accept: "application/json",
                "Content-Type": "application/json"
                }
            }
        );
        return response.data;
    } catch (error) {
        console.error(error.response?.data || error);
    }
};
 
async function inviteUser(emails) {

    const emailBody = {
        emails: emails
    };

    //Invite users to Confluence, this uses basic auth. 
    try {
        const response = await axios.post(`${SITE}/wiki/api/v2/user/access/invite-by-email`, emailBody,
            {
                headers: {
                Authorization: `Basic ${encodedCreds}`,
                Accept: "application/json",
                "Content-Type": "application/json"
                }
            }
        );
        return response.data;
    } catch (error) {
        console.error(error.response?.data || error);
    }
};

async function getUserIds(emails) {

    const userIds= [];
    for (const email of emails) {
        //need to wait since the user isn't immediately available
        await sleep(1500);
        try {
            const response = await axios.get(`https://api.atlassian.com/admin/v2/orgs/${ORG_ID}/directories/${DIRECTORY_ID}/users?searchTerm=${email}`,
                {
                    headers: {
                    Authorization: `Bearer ${ADMIN_API_KEY}`,
                    Accept: "application/json",
                    "Content-Type": "application/json"
                    }
                }
            );
            userIds.push(response.data.data[0].accountId);
        } catch (error) {
            console.error(error.response?.data || error);
        }
    }
    return userIds;
};

async function grantRole(id, role) {

    try {
        const response = await axios.post(`https://api.atlassian.com/admin/v1/orgs/${ORG_ID}/users/${id}/roles/assign`, role,
            {
                headers: {
                Authorization: `Bearer ${ADMIN_API_KEY}`,
                Accept: "application/json",
                "Content-Type": "application/json"
                }
            }
        );
        return response.data;
    } catch (error) {
        console.error(error.response?.data || error);
    }
};

async function addToGroup(groupId, userIds) {

    for (const userId of userIds) {
        const data = {
            accountId: userId
        };
        try {
            const response = await axios.post(`https://api.atlassian.com/admin/v2/orgs/${ORG_ID}/directories/${DIRECTORY_ID}/groups/${groupId}/memberships`, data,
                {
                    headers: {
                    Authorization: `Bearer ${ADMIN_API_KEY}`,
                    Accept: "application/json",
                    "Content-Type": "application/json"
                    }
                }
            );
            //no data in response so nothing to return
            console.log(response.status);
        } catch (error) {
            console.error(error.response?.data || error);
        }
    }
};


async function createUsers(emails, roles = [], groupIds = []) {

    // 1. Invite the users using Confluence API
    const inviteUserResponse = await inviteUser(emails);
    if (inviteUserResponse > 0) {
        console.log(inviteUserResponse);
        // If we get a response with data, the users weren't invited and the list contains the users who couldn't be invited.
        return inviteUserResponse;
    }
    console.log("Invited users");

    // 2. Get User IDs since they aren't provided in response.
    const userIds = await getUserIds(emails);
    console.log(userIds);

    //ChatGPT provided logic for 3, 4
    // 3. Grant roles if provided
    if (roles.length > 0) {
        for (const role of roles) {
            for (const userId of userIds) {
                await grantRole(userId, role);
                console.log("Added to role")
            }
        }
    }

    // 4. Add to groups if groupIds are provided
    if (groupIds.length > 0) {
        for (const groupId of groupIds) {
            await addToGroup(groupId, userIds);
            console.log("Added to group")
        }
    }

    return "Users Invited Successfully";
};

async function createSpace(name, key) {
    const bodyData = {
    name,
    key
    };
    console.log(bodyData);

    //Create confluence spaces, this uses basic auth
    try {
        const response = await axios.post(`${SITE}/wiki/api/v2/spaces`, bodyData,
            {
                headers: {
                Authorization: `Basic ${encodedCreds}`,
                Accept: "application/json",
                "Content-Type": "application/json"
                }
            }
        );
        return response.data;
    } catch (error) {
        console.error(error.response?.data || error);
    }
};



async function userMgmt() {
    const workspaceResponse = await getWorkspaceId();
    //Assumes there is only one Confluence workspace. 
    //ChatGPT provided the destructuring
    const { id: workspaceId } = workspaceResponse.find(w => w.type === "Confluence");
    const createGroupResponse = await createGroup(groupName);
    const { id: groupId } = createGroupResponse;
    const groupIds = [groupId];
    console.log(groupIds);

    const adminRole = [
        {
        "resource": workspaceId,
        "role": "atlassian/admin"
        }
    ];

    //ChatGPT provided the map.
    const adminUsers = users.filter(u => u.role === "admin").map(({ email }) => email);
    const regularUsers = users.filter(u => u.role === "user").map(({ email }) => email);

    const inviteAdminResponse = await createUsers(adminUsers, adminRole);
    console.log(inviteAdminResponse);

    const inviteRegularResponse = await createUsers(regularUsers, [], groupIds);
    console.log(inviteRegularResponse);
};

async function spaceMgmt () {
    //This was an attempt at adding the space roles at Space creation but after some research, I don't think you can apply roles to individual users using the API. 
    const openSpaceRoles =  [
    {
      "principal": {
        "principalType": "USER",
        "principalId": "557058:ed14e1de-8d99-4439-a436-57f7cf0acc5e"
      },
      "roleId": spaceAdminRole
    },
    {
      "principal": {
        "principalType": "USER",
        "principalId": "557058:f6e164df-8f7e-4c8b-856a-c72de41acf30"
      },
      "roleId": spaceUserRole
    },
    {
      "principal": {
        "principalType": "USER",
        "principalId": "557058:ad5ddd6c-b538-443f-b42b-cb854d03a9cb"
      },
      "roleId": spaceUserRole
    },
    {
      "principal": {
        "principalType": "USER",
        "principalId": "557058:e0831244-0609-4168-80da-f8e835f69408"
      },
      "roleId": spaceUserRole
    }
  ]
    //Create open space
    //Should be able to add users to roles on creation but haven't been able to find the write format for the principalId. Docs on this API: https://developer.atlassian.com/cloud/confluence/rest/v2/api-group-space/#api-spaces-post
    //My research lead me to to this api which talks more about the principalId format which leads me to believe it has somewhat limited use: Filters the returned role assignments to the provided principal id. If specified, a principal-type must also be specified. Paired with a principal-type of ACCESS_CLASS, valid values include [anonymous-users, jsm-project-admins, authenticated-users, all-licensed-users, all-product-admins]. https://developer.atlassian.com/cloud/confluence/rest/v2/api-group-space-roles/#api-spaces-id-role-assignments-get
    //With the newer permissions setup in Confluence that uses the space roles, it doesn't look like there is any API I could find for assigning roles for users.
    const createSpaceResponse = await createSpace(collaboratorSpaceName, "COLLAB");
    console.log(createSpaceResponse);

    //Create restricted space
    //There doesn't seem to be an API for modifying space permissions directly. You can create new space roles but not API is available to assign users to them.
    //This API was promising but has the same problem as noted in the comments above. https://developer.atlassian.com/cloud/confluence/rest/v2/api-group-space-roles/#api-spaces-id-role-assignments-post
    const restrictedSpaceResponse = await createSpace(restrictedSpaceName, "RS");
    console.log(restrictedSpaceResponse);


    //Create page in open space w/image. Started looking into using Atlas Doc Format for this since it likely is the best way to embed an image. That or wiki format.

    //Restrict page access, doesn't look like this is possible in the V2 API, only available with V1 which isn't compatible with a Confluence space made recently.  https://developer.atlassian.com/cloud/confluence/rest/v1/api-group-content-restrictions/#api-group-content-restrictions
}

userMgmt();
spaceMgmt();