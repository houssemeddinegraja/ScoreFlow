using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using System.ComponentModel.DataAnnotations;
namespace Arena.Api.Dtos
{
        public class RegisterRequest
        {
            [Required]
            [StringLength(30, MinimumLength = 3)]
            [RegularExpression("^[a-zA-Z0-9_]+$", ErrorMessage = "Letters, numbers and underscores only please")]
            public string Username { get; set; } = string.Empty;

            [Required]
            [EmailAddress(ErrorMessage = "A *valid* email address please")]
            public string Email { get; set; } = string.Empty;

            [Required]
            [StringLength(100, MinimumLength = 8)]
            public string Password { get; set; } = string.Empty;
        }

        public class LoginRequest
        {
            [Required]
            public string Identifier { get; set; } = string.Empty;

            [Required]
            [StringLength(100, MinimumLength = 8)]
            public string Password { get; set; } = string.Empty;
        }

        public class UserResponse
        {
            public string Id { get; set; } = string.Empty;
            public string Username { get; set; } = string.Empty;
            public string Email { get; set; } = string.Empty;
            public List<string> Roles { get; set; } = new List<string>();
        }
}