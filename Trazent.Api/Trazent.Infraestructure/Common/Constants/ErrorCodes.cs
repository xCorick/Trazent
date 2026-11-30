using System;
using System.Collections.Generic;
using System.Text;

namespace Trazent.Infraestructure.Common.Constants
{
    public class ErrorCodes
    {
        public const string BadUserInput = "BAD_USER_INPUT";
        public const string Unauthenticated = "UNAUTHENTICATED";
        public const string Forbidden = "FORBIDDEN";
        public const string NotFound = "NOT_FOUND";
        public const string Conflict = "CONFLICT";
        public const string InternalServerError = "INTERNAL_SERVER_ERROR";
        public const string NotFoundElement = "NOT_FOUND_ELEMENT";
        public const string SiteNotFound = "SITE_NOT_FOUND";
        public const string PasswordIsRequired = "PASSWORD_IS_REQUIRED";
    }
}
