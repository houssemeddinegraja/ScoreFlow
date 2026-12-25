using Arena.Api.Dtos;
using Arena.Api.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;

namespace Arena.Api.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController : ControllerBase
{
    private readonly UserManager<AppUser> _users;
    private readonly SignInManager<AppUser> _signIn;

    public AuthController(UserManager<AppUser> users, SignInManager<AppUser> signIn)
    {
        _users = users;
        _signIn = signIn;
    }

    [HttpPost("register")]
    public async Task<ActionResult<UserResponse>> Register(RegisterRequest request)
    {
        var user = new AppUser { UserName = request.Username, Email = request.Email };
        var result = await _users.CreateAsync(user, request.Password);
        if (!result.Succeeded)
        {
            foreach (var error in result.Errors)
                ModelState.AddModelError(error.Code, error.Description);
            return ValidationProblem(ModelState);
        }

        await _users.AddToRoleAsync(user, "Player");
        await _signIn.SignInAsync(user, isPersistent: true);
        return await ToResponseAsync(user);
    }

    [HttpPost("login")]
    public async Task<ActionResult<UserResponse>> Login(LoginRequest request)
    {
        var user = request.Identifier.Contains('@')
            ? await _users.FindByEmailAsync(request.Identifier)
            : await _users.FindByNameAsync(request.Identifier);

        if (user is null)
            return Unauthorized();

        var result = await _signIn.PasswordSignInAsync(
            user,
            request.Password,
            isPersistent: true,
            lockoutOnFailure: true);

        if (!result.Succeeded)
            return Unauthorized();

        return await ToResponseAsync(user);
    }

    [HttpPost("logout")]
    [Authorize]
    public async Task<IActionResult> Logout()
    {
        await _signIn.SignOutAsync();
        return NoContent();
    }

    [HttpGet("me")]
    [Authorize]
    public async Task<ActionResult<UserResponse>> Me()
    {
        var user = await _users.GetUserAsync(User);
        if (user is null)
            return Unauthorized();

        return await ToResponseAsync(user);
    }

    private async Task<UserResponse> ToResponseAsync(AppUser user) => new()
    {
        Id = user.Id,
        Username = user.UserName!,
        Email = user.Email!,
        Roles = (await _users.GetRolesAsync(user)).ToList()
    };
}